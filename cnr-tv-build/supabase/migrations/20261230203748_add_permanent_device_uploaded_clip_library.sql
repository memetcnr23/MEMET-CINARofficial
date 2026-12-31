-- Permanent device-uploaded AzMet TV clip library.
-- This migration deliberately does not add uploaded clips to the live playout source.
-- All new uploads remain inactive with HLS conversion waiting for explicit owner activation.

alter table public.azmet_tv_clip_library
  alter column source_url set default '';

alter table public.azmet_tv_clip_library
  add column if not exists storage_url text,
  add column if not exists blob_pathname text,
  add column if not exists file_name text not null default '',
  add column if not exists mime_type text not null default '',
  add column if not exists file_size_bytes bigint not null default 0,
  add column if not exists upload_status text not null default 'uploaded',
  add column if not exists upload_error text not null default '',
  add column if not exists uploaded_at timestamptz,
  add column if not exists hls_status text not null default 'waiting_for_activation',
  add column if not exists hls_manifest_url text,
  add column if not exists is_active boolean not null default false;

alter table public.azmet_tv_clip_library
  alter column source_url drop not null;

-- Empty source URL is allowed only while the original device file upload is pending.
-- A successful Blob upload replaces it with the verified HTTPS Blob URL.
alter table public.azmet_tv_clip_library
  drop constraint if exists azmet_tv_clip_library_source_url_check;

alter table public.azmet_tv_clip_library
  add constraint azmet_tv_clip_library_source_url_check
  check (source_url is null or source_url = '' or source_url ~ '^https://');

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid='public.azmet_tv_clip_library'::regclass
      and conname='azmet_tv_clip_library_upload_status_check'
  ) then
    alter table public.azmet_tv_clip_library
      add constraint azmet_tv_clip_library_upload_status_check
      check (upload_status in ('uploading','uploaded','upload_failed'));
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid='public.azmet_tv_clip_library'::regclass
      and conname='azmet_tv_clip_library_hls_status_check'
  ) then
    alter table public.azmet_tv_clip_library
      add constraint azmet_tv_clip_library_hls_status_check
      check (hls_status in ('waiting_for_activation','queued','processing','ready','failed'));
  end if;
end $$;

create index if not exists azmet_tv_clip_library_upload_status_idx
  on public.azmet_tv_clip_library(upload_status, created_at desc);
create index if not exists azmet_tv_clip_library_playout_idx
  on public.azmet_tv_clip_library(is_active, hls_status, created_at desc);

create or replace function public.azmet_tv_admin_clip_library(
  p_action text,
  p_token text,
  p_payload jsonb default '{}'::jsonb
) returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_hash text;
  v_result jsonb;
  v_id uuid;
  v_title text;
  v_artist text;
  v_song text;
  v_duration integer;
  v_notes text;
  v_file_name text;
  v_mime_type text;
  v_file_size bigint;
  v_storage_url text;
  v_blob_pathname text;
  v_upload_error text;
begin
  select token_hash into v_hash
  from public.azmet_tv_admin_secrets
  where id = 1;

  if p_token is null or v_hash is null or
     v_hash <> encode(extensions.digest(convert_to(p_token, 'UTF8'), 'sha256'), 'hex') then
    raise exception 'Yetkisiz yönetim isteği.' using errcode = '42501';
  end if;

  if p_action = 'list' then
    select coalesce(jsonb_agg(to_jsonb(c) order by c.created_at desc), '[]'::jsonb)
      into v_result
    from public.azmet_tv_clip_library c;
    return v_result;

  elsif p_action = 'upload_init' then
    v_title := trim(coalesce(p_payload->>'title', ''));
    v_artist := trim(coalesce(p_payload->>'artist', ''));
    v_song := trim(coalesce(p_payload->>'song_title', ''));
    v_file_name := left(trim(coalesce(p_payload->>'file_name', '')), 240);
    v_mime_type := lower(trim(coalesce(p_payload->>'mime_type', '')));
    v_file_size := coalesce(nullif(p_payload->>'file_size_bytes', '')::bigint, 0);
    v_duration := greatest(0, least(86400, coalesce(nullif(p_payload->>'duration_seconds','')::integer, 0)));
    v_notes := left(trim(coalesce(p_payload->>'notes', '')), 2000);

    if char_length(v_title) not between 1 and 180 or
       char_length(v_artist) not between 1 and 120 or
       char_length(v_song) not between 1 and 180 or
       char_length(v_file_name) not between 1 and 240 or
       v_mime_type not in ('video/mp4','video/quicktime','video/webm','video/x-matroska') or
       v_file_size < 1 or v_file_size > 10737418240 then
      raise exception 'Klip bilgilerini, video biçimini veya dosya boyutunu kontrol et. En fazla 10 GB kabul edilir.' using errcode = '22023';
    end if;

    insert into public.azmet_tv_clip_library
      (title, artist, song_title, source_url, thumbnail_url, duration_seconds, notes,
       file_name, mime_type, file_size_bytes, upload_status, hls_status, is_active)
    values
      (v_title, v_artist, v_song, '', '', v_duration, v_notes,
       v_file_name, v_mime_type, v_file_size, 'uploading', 'waiting_for_activation', false)
    returning to_jsonb(azmet_tv_clip_library.*) into v_result;

    return v_result;

  elsif p_action = 'upload_authorize' then
    v_id := (p_payload->>'id')::uuid;
    select to_jsonb(c) into v_result
    from public.azmet_tv_clip_library c
    where c.id = v_id and c.upload_status = 'uploading'
      and c.storage_url is null;

    if v_result is null then
      raise exception 'Yükleme kaydı bulunamadı veya artık yüklemeye açık değil.' using errcode = '22023';
    end if;

    return v_result;

  elsif p_action = 'upload_finish' then
    v_id := (p_payload->>'id')::uuid;
    v_storage_url := trim(coalesce(p_payload->>'storage_url', ''));
    v_blob_pathname := trim(coalesce(p_payload->>'blob_pathname', ''));
    v_mime_type := lower(trim(coalesce(p_payload->>'mime_type', '')));
    v_file_size := coalesce(nullif(p_payload->>'file_size_bytes', '')::bigint, 0);

    if v_storage_url !~ '^https://' or
       v_blob_pathname !~ ('^azmet-tv/clips/' || v_id::text || '/[A-Za-z0-9._-]+$') or
       v_mime_type not in ('video/mp4','video/quicktime','video/webm','video/x-matroska') or
       v_file_size < 1 or v_file_size > 10737418240 then
      raise exception 'Video dosyasının Blob bilgileri doğrulanamadı.' using errcode = '22023';
    end if;

    update public.azmet_tv_clip_library c
      set storage_url = v_storage_url,
          source_url = v_storage_url,
          blob_pathname = v_blob_pathname,
          mime_type = v_mime_type,
          file_size_bytes = v_file_size,
          upload_status = 'uploaded',
          upload_error = '',
          uploaded_at = coalesce(c.uploaded_at, now()),
          hls_status = 'waiting_for_activation',
          is_active = false
    where c.id = v_id
      and (c.upload_status in ('uploading','upload_failed') or c.storage_url = v_storage_url)
      and (c.storage_url is null or c.storage_url = v_storage_url)
    returning to_jsonb(c.*) into v_result;

    if v_result is null then
      raise exception 'Klip kaydı bulunamadı veya farklı bir dosyaya bağlı.' using errcode = '22023';
    end if;

    return v_result;

  elsif p_action = 'upload_fail' then
    v_id := (p_payload->>'id')::uuid;
    v_upload_error := left(trim(coalesce(p_payload->>'error', 'Yükleme tamamlanamadı.')), 500);

    update public.azmet_tv_clip_library c
      set upload_status = 'upload_failed',
          upload_error = v_upload_error
    where c.id = v_id and c.upload_status = 'uploading' and c.storage_url is null
    returning to_jsonb(c.*) into v_result;

    return coalesce(v_result, jsonb_build_object('updated', false));

  else
    raise exception 'Desteklenmeyen işlem. Klip dosyaları silinmez ve yayın akışına otomatik alınmaz.' using errcode = '22023';
  end if;
end;
$$;

revoke all on function public.azmet_tv_admin_clip_library(text,text,jsonb) from public;
grant execute on function public.azmet_tv_admin_clip_library(text,text,jsonb) to anon, authenticated;

-- Metadata fields identified from the clip's own audio/video.
alter table public.azmet_tv_clip_library
  add column if not exists album text not null default '',
  add column if not exists release_year integer,
  add column if not exists director text not null default '',
  add column if not exists genre text not null default '',
  add column if not exists language text not null default '',
  add column if not exists credits text not null default '',
  add column if not exists video_description text not null default '',
  add column if not exists analysis_status text not null default 'pending',
  add column if not exists analysis_confidence numeric,
  add column if not exists analysis_error text not null default '',
  add column if not exists analysis_result jsonb not null default '{}'::jsonb,
  add column if not exists analyzed_at timestamptz;

do $$ begin
  if not exists (
    select 1 from pg_constraint
    where conrelid='public.azmet_tv_clip_library'::regclass
      and conname='azmet_tv_clip_library_analysis_status_check'
  ) then
    alter table public.azmet_tv_clip_library
      add constraint azmet_tv_clip_library_analysis_status_check
      check (analysis_status in ('pending','analyzing','complete','failed'));
  end if;
end $$;

create or replace function public.azmet_tv_admin_clip_metadata_update(
  p_token text,
  p_id uuid,
  p_metadata jsonb,
  p_confidence numeric
) returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_hash text;
  v_result jsonb;
  v_year integer;
begin
  select token_hash into v_hash from public.azmet_tv_admin_secrets where id=1;
  if p_token is null or v_hash is null or
     v_hash <> encode(extensions.digest(convert_to(p_token,'UTF8'),'sha256'),'hex') then
    raise exception 'Yetkisiz yönetim isteği.' using errcode='42501';
  end if;
  v_year := nullif(p_metadata->>'release_year','')::integer;
  if v_year is not null and v_year not between 1900 and 2100 then v_year := null; end if;
  update public.azmet_tv_clip_library
  set title=left(coalesce(nullif(trim(p_metadata->>'title'),''),title),180),
      artist=left(coalesce(nullif(trim(p_metadata->>'artist'),''),''),120),
      song_title=left(coalesce(nullif(trim(p_metadata->>'song_title'),''),''),180),
      album=left(coalesce(trim(p_metadata->>'album'),''),180),
      release_year=v_year,
      director=left(coalesce(trim(p_metadata->>'director'),''),120),
      genre=left(coalesce(trim(p_metadata->>'genre'),''),100),
      language=left(coalesce(trim(p_metadata->>'language'),''),80),
      credits=left(coalesce(trim(p_metadata->>'credits'),''),1200),
      video_description=left(coalesce(trim(p_metadata->>'description'),''),1000),
      notes=left(concat_ws(E'\n',nullif(notes,''),nullif(trim(p_metadata->>'description'),'')),2000),
      duration_seconds=greatest(0,least(86400,coalesce(nullif(p_metadata->>'duration_seconds','')::integer,duration_seconds))),
      analysis_status='complete',
      analysis_confidence=greatest(0,least(1,coalesce(p_confidence,0))),
      analysis_error='',
      analysis_result=coalesce(p_metadata,'{}'::jsonb),
      analyzed_at=now()
  where id=p_id and upload_status='uploaded' and storage_url is not null
  returning to_jsonb(azmet_tv_clip_library.*) into v_result;
  if v_result is null then raise exception 'Yüklenmiş klip kaydı bulunamadı.' using errcode='22023'; end if;
  return v_result;
end;
$$;
revoke all on function public.azmet_tv_admin_clip_metadata_update(text,uuid,jsonb,numeric) from public;
grant execute on function public.azmet_tv_admin_clip_metadata_update(text,uuid,jsonb,numeric) to anon, authenticated;

create or replace function public.azmet_tv_admin_clip_analysis_status(
  p_token text,p_id uuid,p_status text,p_error text default ''
) returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare v_hash text; v_result jsonb;
begin
  select token_hash into v_hash from public.azmet_tv_admin_secrets where id=1;
  if p_token is null or v_hash is null or
     v_hash <> encode(extensions.digest(convert_to(p_token,'UTF8'),'sha256'),'hex') then
    raise exception 'Yetkisiz yönetim isteği.' using errcode='42501';
  end if;
  if p_status not in ('pending','analyzing','failed') then
    raise exception 'Geçersiz analiz durumu.' using errcode='22023';
  end if;
  update public.azmet_tv_clip_library
  set analysis_status=p_status, analysis_error=left(coalesce(p_error,''),500)
  where id=p_id and upload_status='uploaded'
  returning to_jsonb(azmet_tv_clip_library.*) into v_result;
  return coalesce(v_result,'{}'::jsonb);
end;
$$;
revoke all on function public.azmet_tv_admin_clip_analysis_status(text,uuid,text,text) from public;
grant execute on function public.azmet_tv_admin_clip_analysis_status(text,uuid,text,text) to anon, authenticated;
