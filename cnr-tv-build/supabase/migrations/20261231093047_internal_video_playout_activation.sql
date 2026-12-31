-- Internal AzMet TV playout and recorder RPCs. The API never reads the YouTube catalog.
create or replace function public.azmet_tv_activate_uploaded_clip()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.upload_status = 'uploaded' and new.storage_url is not null then
    new.is_active := true;
  end if;
  return new;
end;
$$;

drop trigger if exists azmet_tv_activate_uploaded_clip on public.azmet_tv_clip_library;
create trigger azmet_tv_activate_uploaded_clip
before insert or update of upload_status, storage_url
on public.azmet_tv_clip_library
for each row execute function public.azmet_tv_activate_uploaded_clip();

update public.azmet_tv_clip_library
set is_active = true
where upload_status = 'uploaded'
  and storage_url is not null
  and storage_url ~ '^https://';

create or replace function public.azmet_tv_public_playout_clips()
returns table (
  id uuid,
  title text,
  artist text,
  song_title text,
  storage_url text,
  duration_seconds integer,
  uploaded_at timestamptz,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select c.id, c.title, c.artist, c.song_title, c.storage_url,
         c.duration_seconds, c.uploaded_at, c.created_at
  from public.azmet_tv_clip_library c
  where c.is_active = true
    and c.upload_status = 'uploaded'
    and c.storage_url is not null
    and c.storage_url ~ '^https://'
  order by c.created_at asc;
$$;
revoke all on function public.azmet_tv_public_playout_clips() from public;
revoke all on function public.azmet_tv_public_playout_clips() from authenticated;
grant execute on function public.azmet_tv_public_playout_clips() to anon;

create or replace function public.azmet_tv_public_set_clip_duration(
  p_id uuid,
  p_duration_seconds integer
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_id is null or p_duration_seconds is null or p_duration_seconds not between 60 and 7200 then
    return false;
  end if;
  update public.azmet_tv_clip_library
  set duration_seconds = p_duration_seconds
  where id = p_id and is_active = true and upload_status = 'uploaded'
    and storage_url is not null and duration_seconds = 0;
  return found;
end;
$$;
revoke all on function public.azmet_tv_public_set_clip_duration(uuid, integer) from public;
revoke all on function public.azmet_tv_public_set_clip_duration(uuid, integer) from authenticated;
grant execute on function public.azmet_tv_public_set_clip_duration(uuid, integer) to anon;

create or replace function public.azmet_tv_worker_heartbeat(
  p_token text,
  p_worker_id text,
  p_stream_status text,
  p_recorder_status text,
  p_message text default '',
  p_metadata jsonb default '{}'::jsonb
) returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_hash text;
  v_row jsonb;
begin
  select token_hash into v_hash from public.azmet_tv_admin_secrets where id = 1;
  if p_token is null or v_hash is null or
     v_hash <> encode(extensions.digest(convert_to(p_token, 'UTF8'), 'sha256'), 'hex') then
    raise exception 'Yetkisiz worker heartbeat.' using errcode = '42501';
  end if;
  if p_worker_id is null or p_worker_id !~ '^[A-Za-z0-9._-]{3,100}$' then
    raise exception 'Geçersiz worker kimliği.' using errcode = '22023';
  end if;
  if p_stream_status not in ('online','offline','starting','recording','error','unknown')
     or p_recorder_status not in ('online','offline','starting','recording','error','unknown') then
    raise exception 'Geçersiz worker durumu.' using errcode = '22023';
  end if;
  insert into public.azmet_tv_workers (worker_id,last_seen,stream_status,recorder_status,message,metadata)
  values (p_worker_id,now(),p_stream_status,p_recorder_status,left(coalesce(p_message,''),500),
    case when jsonb_typeof(p_metadata)='object' then p_metadata else '{}'::jsonb end)
  on conflict (worker_id) do update
  set last_seen=excluded.last_seen,stream_status=excluded.stream_status,
      recorder_status=excluded.recorder_status,message=excluded.message,metadata=excluded.metadata
  returning to_jsonb(public.azmet_tv_workers.*) into v_row;
  return v_row;
end;
$$;
revoke all on function public.azmet_tv_worker_heartbeat(text,text,text,text,text,jsonb) from public;
revoke all on function public.azmet_tv_worker_heartbeat(text,text,text,text,text,jsonb) from authenticated;
grant execute on function public.azmet_tv_worker_heartbeat(text,text,text,text,text,jsonb) to anon;

create or replace function public.azmet_tv_worker_recording_update(
  p_token text,
  p_payload jsonb
) returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_hash text;
  v_type text;
  v_status text;
  v_title text;
  v_date date;
  v_started timestamptz;
  v_ended timestamptz;
  v_storage text;
  v_path text;
  v_key text;
  v_id uuid;
  v_parent uuid;
  v_bytes bigint;
  v_duration integer;
  v_error text;
  v_meta jsonb;
  v_existing uuid;
  v_result jsonb;
begin
  select token_hash into v_hash from public.azmet_tv_admin_secrets where id = 1;
  if p_token is null or v_hash is null or
     v_hash <> encode(extensions.digest(convert_to(p_token,'UTF8'),'sha256'),'hex') then
    raise exception 'Yetkisiz kayıt worker isteği.' using errcode = '42501';
  end if;

  v_type := left(coalesce(p_payload->>'type',''),20);
  v_status := coalesce(nullif(p_payload->>'status',''),'completed');
  v_title := left(trim(coalesce(p_payload->>'title','')),180);
  v_date := nullif(p_payload->>'recording_date','')::date;
  v_started := nullif(p_payload->>'started_at','')::timestamptz;
  v_ended := nullif(p_payload->>'ended_at','')::timestamptz;
  v_storage := trim(coalesce(p_payload->>'storage_url',''));
  v_path := left(trim(coalesce(p_payload->>'object_path','')),500);
  v_key := left(trim(coalesce(p_payload->>'recording_key','')),180);
  v_id := nullif(p_payload->>'recording_id','')::uuid;
  v_parent := nullif(p_payload->>'recording_id_parent','')::uuid;
  v_bytes := coalesce(nullif(p_payload->>'byte_size','')::bigint,0);
  v_duration := coalesce(nullif(p_payload->>'duration_seconds','')::integer,0);
  v_error := left(trim(coalesce(p_payload->>'error_message','')),1000);

  if v_type not in ('daily','hourly','program','ad_break','event')
     or v_status not in ('recording','completed','failed')
     or v_title = '' or v_date is null or v_started is null or v_bytes < 0 or v_duration < 0 then
    raise exception 'Kayıt başlığı, tarihi, türü veya durumu geçersiz.' using errcode = '22023';
  end if;
  if v_status='completed' and (v_storage !~ '^https://' or v_path='' or v_ended is null) then
    raise exception 'Tamamlanan kayıt için dosya adresi, nesne yolu ve bitiş zamanı gerekli.' using errcode = '22023';
  end if;
  if v_storage<>'' and v_storage !~ '^https://' then
    raise exception 'Kayıt dosyası adresi geçersiz.' using errcode = '22023';
  end if;

  v_meta := case when jsonb_typeof(p_payload->'metadata')='object' then p_payload->'metadata' else '{}'::jsonb end;
  if v_key<>'' then v_meta := v_meta || jsonb_build_object('recording_key',v_key); end if;
  if v_path<>'' then v_meta := v_meta || jsonb_build_object('object_path',v_path); end if;
  if v_status='failed' and v_error<>'' then v_meta := v_meta || jsonb_build_object('error_message',v_error); end if;

  if v_type='daily' then
    if v_id is null then
      select id into v_existing from public.azmet_tv_recordings
      where recording_type='daily' and recording_date=v_date
      order by created_at desc limit 1;
    else v_existing := v_id;
    end if;
    if v_existing is not null then
      update public.azmet_tv_recordings
      set title=v_title,started_at=v_started,
          ended_at=case when v_status='recording' then null else v_ended end,
          status=v_status,
          storage_url=case when v_status='completed' then v_storage else null end,
          object_path=nullif(v_path,''),
          byte_size=v_bytes,duration_seconds=v_duration,
          error_message=case when v_status='failed' then coalesce(nullif(v_error,''),'Kayıt hatası.') else '' end,
          metadata=v_meta,updated_at=now()
      where id=v_existing returning to_jsonb(public.azmet_tv_recordings.*) into v_result;
    else
      insert into public.azmet_tv_recordings (
        recording_type,title,recording_date,started_at,ended_at,status,storage_url,
        object_path,byte_size,duration_seconds,is_public,error_message,metadata
      ) values (
        'daily',v_title,v_date,v_started,
        case when v_status='recording' then null else v_ended end,
        v_status,case when v_status='completed' then v_storage else null end,
        nullif(v_path,''),v_bytes,v_duration,true,
        case when v_status='failed' then coalesce(nullif(v_error,''),'Kayıt hatası.') else '' end,
        v_meta
      ) returning to_jsonb(public.azmet_tv_recordings.*) into v_result;
    end if;
    return v_result;
  end if;

  if v_id is null and v_key<>'' then
    select id into v_existing from public.azmet_tv_recording_segments
    where metadata->>'recording_key'=v_key order by created_at desc limit 1;
  else v_existing := v_id;
  end if;

  if v_existing is not null then
    update public.azmet_tv_recording_segments
    set recording_id=coalesce(v_parent,recording_id),segment_type=v_type,title=v_title,
        started_at=v_started,ended_at=case when v_status='recording' then null else v_ended end,
        status=v_status,storage_url=case when v_status='completed' then v_storage else null end,
        byte_size=v_bytes,duration_seconds=v_duration,metadata=v_meta
    where id=v_existing returning to_jsonb(public.azmet_tv_recording_segments.*) into v_result;
  else
    insert into public.azmet_tv_recording_segments (
      recording_id,segment_type,title,started_at,ended_at,status,storage_url,
      byte_size,duration_seconds,is_public,metadata
    ) values (
      v_parent,v_type,v_title,v_started,
      case when v_status='recording' then null else v_ended end,
      v_status,case when v_status='completed' then v_storage else null end,
      v_bytes,v_duration,true,v_meta
    ) returning to_jsonb(public.azmet_tv_recording_segments.*) into v_result;
  end if;
  return v_result;
end;
$$;
revoke all on function public.azmet_tv_worker_recording_update(text,jsonb) from public;
revoke all on function public.azmet_tv_worker_recording_update(text,jsonb) from authenticated;
grant execute on function public.azmet_tv_worker_recording_update(text,jsonb) to anon;
