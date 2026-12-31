
alter table public.azmet_tv_clip_library
  add column if not exists metadata_source text not null default 'ai';

alter table public.azmet_tv_clip_library
  alter column metadata_source set default 'manual';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid='public.azmet_tv_clip_library'::regclass
      and conname='azmet_tv_clip_library_metadata_source_check'
  ) then
    alter table public.azmet_tv_clip_library
      add constraint azmet_tv_clip_library_metadata_source_check
      check (metadata_source in ('manual','ai'));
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
  select token_hash into v_hash
  from public.azmet_tv_admin_secrets
  where id = 1;

  if p_token is null or v_hash is null or
     v_hash <> encode(extensions.digest(convert_to(p_token, 'UTF8'), 'sha256'), 'hex') then
    raise exception 'Yetkisiz yönetim isteği.' using errcode = '42501';
  end if;

  v_year := nullif(p_metadata->>'release_year', '')::integer;
  if v_year is not null and v_year not between 1900 and 2100 then
    v_year := null;
  end if;

  update public.azmet_tv_clip_library
  set title = left(coalesce(nullif(trim(p_metadata->>'title'), ''), title), 180),
      artist = left(coalesce(nullif(trim(p_metadata->>'artist'), ''), ''), 120),
      song_title = left(coalesce(nullif(trim(p_metadata->>'song_title'), ''), ''), 180),
      album = left(coalesce(trim(p_metadata->>'album'), ''), 180),
      release_year = v_year,
      director = left(coalesce(trim(p_metadata->>'director'), ''), 120),
      genre = left(coalesce(trim(p_metadata->>'genre'), ''), 100),
      language = left(coalesce(trim(p_metadata->>'language'), ''), 80),
      credits = left(coalesce(trim(p_metadata->>'credits'), ''), 1200),
      video_description = left(coalesce(trim(p_metadata->>'description'), ''), 1000),
      notes = left(concat_ws(E'\n', nullif(notes, ''), nullif(trim(p_metadata->>'description'), '')), 2000),
      duration_seconds = greatest(0, least(86400, coalesce(nullif(p_metadata->>'duration_seconds', '')::integer, duration_seconds))),
      analysis_status = 'complete',
      analysis_confidence = greatest(0, least(1, coalesce(p_confidence, 0))),
      analysis_error = '',
      analysis_result = coalesce(p_metadata, '{}'::jsonb),
      metadata_source = 'ai',
      analyzed_at = now()
  where id = p_id
    and upload_status = 'uploaded'
    and storage_url is not null
  returning to_jsonb(public.azmet_tv_clip_library.*) into v_result;

  if v_result is null then
    raise exception 'Yüklenmiş klip kaydı bulunamadı.' using errcode = '22023';
  end if;

  return v_result;
end;
$$;

revoke all on function public.azmet_tv_admin_clip_metadata_update(text, uuid, jsonb, numeric) from public;
grant execute on function public.azmet_tv_admin_clip_metadata_update(text, uuid, jsonb, numeric) to anon, authenticated;

create or replace function public.azmet_tv_admin_clip_manage(
  p_action text,
  p_token text,
  p_id uuid,
  p_artist text default null,
  p_song_title text default null
) returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_hash text;
  v_artist text;
  v_song text;
  v_result jsonb;
begin
  select token_hash into v_hash
  from public.azmet_tv_admin_secrets
  where id = 1;

  if p_token is null or v_hash is null or
     v_hash <> encode(extensions.digest(convert_to(p_token, 'UTF8'), 'sha256'), 'hex') then
    raise exception 'Yetkisiz yönetim isteği.' using errcode = '42501';
  end if;

  if p_id is null then
    raise exception 'Klip kimliği gerekli.' using errcode = '22023';
  end if;

  if p_action = 'update' then
    v_artist := left(trim(coalesce(p_artist, '')), 120);
    v_song := left(trim(coalesce(p_song_title, '')), 180);

    if v_artist = '' or v_song = '' then
      raise exception 'Sanatçı adı ve şarkı adı boş bırakılamaz.' using errcode = '22023';
    end if;

    update public.azmet_tv_clip_library c
    set artist = v_artist,
        song_title = v_song,
        metadata_source = 'manual',
        analysis_status = 'complete',
        analysis_confidence = null,
        analysis_error = '',
        analysis_result = coalesce(c.analysis_result, '{}'::jsonb) ||
          jsonb_build_object('source', 'manual', 'verified_by_admin', true)
    where c.id = p_id
      and c.upload_status = 'uploaded'
      and c.storage_url is not null
    returning to_jsonb(c.*) into v_result;

    if v_result is null then
      raise exception 'Düzenlenecek klip kaydı bulunamadı.' using errcode = '22023';
    end if;

    return v_result;

  elsif p_action = 'delete' then
    select to_jsonb(c.*)
    into v_result
    from public.azmet_tv_clip_library c
    where c.id = p_id;

    if v_result is null then
      return null;
    end if;

    delete from public.azmet_tv_clip_library
    where id = p_id;

    return v_result;
  end if;

  raise exception 'Desteklenmeyen klip yönetimi işlemi.' using errcode = '22023';
end;
$$;

revoke all on function public.azmet_tv_admin_clip_manage(text, text, uuid, text, text) from public;
revoke all on function public.azmet_tv_admin_clip_manage(text, text, uuid, text, text) from authenticated;
grant execute on function public.azmet_tv_admin_clip_manage(text, text, uuid, text, text) to anon;
