create extension if not exists pgcrypto;

create table if not exists public.azmet_tv_assets (
  id uuid primary key default gen_random_uuid(),
  asset_type text not null check (asset_type in ('music_video','concert','program','advertisement','promo','bumper','announcement','other')),
  title text not null,
  artist text not null default '',
  description text not null default '',
  playback_url text not null,
  source_url text,
  duration_seconds integer not null default 0 check (duration_seconds >= 0),
  license_status text not null default 'pending' check (license_status in ('pending','cleared','expired','not_required')),
  license_notes text not null default '',
  is_active boolean not null default true,
  sort_order integer not null default 0,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.azmet_tv_programs (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  description text not null default '',
  duration_seconds integer not null default 3600 check (duration_seconds between 60 and 86400),
  status text not null default 'draft' check (status in ('draft','ready','published','archived')),
  ai_generated boolean not null default false,
  script jsonb not null default '{}'::jsonb,
  graphics jsonb not null default '{}'::jsonb,
  intro_asset_id uuid references public.azmet_tv_assets(id) on delete set null,
  outro_asset_id uuid references public.azmet_tv_assets(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.azmet_tv_ad_breaks (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  duration_seconds integer not null default 1800 check (duration_seconds between 1 and 86400),
  asset_ids uuid[] not null default '{}'::uuid[],
  start_bumper_asset_id uuid references public.azmet_tv_assets(id) on delete set null,
  end_bumper_asset_id uuid references public.azmet_tv_assets(id) on delete set null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.azmet_tv_schedule (
  id uuid primary key default gen_random_uuid(),
  slot_type text not null check (slot_type in ('asset','program','ad_break','playlist','fallback')),
  title text not null,
  asset_id uuid references public.azmet_tv_assets(id) on delete set null,
  program_id uuid references public.azmet_tv_programs(id) on delete set null,
  ad_break_id uuid references public.azmet_tv_ad_breaks(id) on delete set null,
  days_of_week smallint[] not null default array[0,1,2,3,4,5,6]::smallint[],
  local_start_time time not null,
  timezone text not null default 'Europe/Istanbul',
  starts_on date,
  ends_on date,
  duration_seconds integer not null default 0 check (duration_seconds >= 0),
  priority integer not null default 100,
  is_active boolean not null default true,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint azmet_tv_schedule_single_target check (num_nonnulls(asset_id, program_id, ad_break_id) <= 1),
  constraint azmet_tv_schedule_date_order check (ends_on is null or starts_on is null or ends_on >= starts_on)
);

create table if not exists public.azmet_tv_recordings (
  id uuid primary key default gen_random_uuid(),
  recording_type text not null check (recording_type in ('daily','hourly','program','ad_break','event')),
  title text not null,
  recording_date date not null,
  started_at timestamptz not null,
  ended_at timestamptz,
  status text not null default 'recording' check (status in ('queued','recording','processing','completed','failed')),
  storage_url text,
  hls_manifest_url text,
  object_path text,
  byte_size bigint not null default 0 check (byte_size >= 0),
  duration_seconds integer not null default 0 check (duration_seconds >= 0),
  is_public boolean not null default true,
  error_message text not null default '',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists azmet_tv_recordings_archive_idx
  on public.azmet_tv_recordings (recording_date desc, recording_type, started_at desc);
create unique index if not exists azmet_tv_recordings_daily_date_uq
  on public.azmet_tv_recordings (recording_date) where recording_type = 'daily';

create table if not exists public.azmet_tv_recording_segments (
  id uuid primary key default gen_random_uuid(),
  recording_id uuid references public.azmet_tv_recordings(id) on delete cascade,
  segment_type text not null check (segment_type in ('hourly','program','ad_break','event')),
  title text not null,
  started_at timestamptz not null,
  ended_at timestamptz,
  storage_url text,
  byte_size bigint not null default 0 check (byte_size >= 0),
  duration_seconds integer not null default 0 check (duration_seconds >= 0),
  status text not null default 'recording' check (status in ('queued','recording','processing','completed','failed')),
  is_public boolean not null default true,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists azmet_tv_recording_segments_started_idx
  on public.azmet_tv_recording_segments (started_at desc, segment_type);

create table if not exists public.azmet_tv_workers (
  worker_id text primary key,
  last_seen timestamptz not null default now(),
  stream_status text not null default 'unknown',
  recorder_status text not null default 'unknown',
  current_asset_id uuid references public.azmet_tv_assets(id) on delete set null,
  message text not null default '',
  metadata jsonb not null default '{}'::jsonb
);

create table if not exists public.azmet_tv_playout_events (
  id uuid primary key default gen_random_uuid(),
  event_type text not null,
  asset_id uuid references public.azmet_tv_assets(id) on delete set null,
  program_id uuid references public.azmet_tv_programs(id) on delete set null,
  title text not null default '',
  occurred_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb
);

create index if not exists azmet_tv_playout_events_occurred_idx
  on public.azmet_tv_playout_events (occurred_at desc);

alter table public.azmet_tv_assets enable row level security;
alter table public.azmet_tv_programs enable row level security;
alter table public.azmet_tv_ad_breaks enable row level security;
alter table public.azmet_tv_schedule enable row level security;
alter table public.azmet_tv_recordings enable row level security;
alter table public.azmet_tv_recording_segments enable row level security;
alter table public.azmet_tv_workers enable row level security;
alter table public.azmet_tv_playout_events enable row level security;

drop policy if exists "Public reads cleared AzMet assets" on public.azmet_tv_assets;
create policy "Public reads cleared AzMet assets"
  on public.azmet_tv_assets for select to anon, authenticated
  using (is_active = true and license_status in ('cleared','not_required'));

drop policy if exists "Public reads published AzMet programmes" on public.azmet_tv_programs;
create policy "Public reads published AzMet programmes"
  on public.azmet_tv_programs for select to anon, authenticated
  using (status = 'published');

drop policy if exists "Public reads active AzMet schedule" on public.azmet_tv_schedule;
create policy "Public reads active AzMet schedule"
  on public.azmet_tv_schedule for select to anon, authenticated
  using (is_active = true);

drop policy if exists "Public reads completed AzMet archive" on public.azmet_tv_recordings;
create policy "Public reads completed AzMet archive"
  on public.azmet_tv_recordings for select to anon, authenticated
  using (status = 'completed' and is_public = true);

drop policy if exists "Public reads completed AzMet segments" on public.azmet_tv_recording_segments;
create policy "Public reads completed AzMet segments"
  on public.azmet_tv_recording_segments for select to anon, authenticated
  using (status = 'completed' and is_public = true);

grant select on public.azmet_tv_assets to anon, authenticated;
grant select on public.azmet_tv_programs to anon, authenticated;
grant select on public.azmet_tv_schedule to anon, authenticated;
grant select on public.azmet_tv_recordings to anon, authenticated;
grant select on public.azmet_tv_recording_segments to anon, authenticated;

-- All write permissions are intentionally reserved for server-side service credentials.
-- Never grant anon/authenticated write access to media, schedules, archives, or worker health.
