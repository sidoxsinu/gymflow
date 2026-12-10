-- GymFlow Supabase Postgres schema & Row Level Security
-- Kept server-side behind SUPABASE_SERVICE_ROLE_KEY; direct anonymous client access is denied by RLS.

create table if not exists public.gyms (
  id uuid primary key,
  name text not null check (char_length(name) between 1 and 120),
  location text not null default '' check (char_length(location) <= 160),
  join_code text not null unique check (join_code ~ '^[a-f0-9]{24}$'),
  created_at timestamptz not null default now()
);

create table if not exists public.gym_members (
  id uuid primary key,
  gym_id uuid not null references public.gyms(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 60),
  goal text not null check (goal in ('strength', 'fitness', 'mobility')),
  level text not null check (level in ('beginner', 'intermediate', 'advanced')),
  preferred_equipment_ids jsonb not null default '[]'::jsonb,
  time_budget_minutes integer not null check (time_budget_minutes between 5 and 240),
  active boolean not null default true,
  token_hash text not null unique,
  joined_at timestamptz not null default now()
);

create index if not exists idx_gym_members_gym_id on public.gym_members(gym_id);

create table if not exists public.gym_configs (
  gym_id uuid primary key references public.gyms(id) on delete cascade,
  equipment jsonb not null default '[]'::jsonb,
  zones jsonb not null default '[]'::jsonb,
  cameras jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.workout_sessions (
  id text primary key,
  gym_id uuid references public.gyms(id) on delete set null,
  member_id uuid references public.gym_members(id) on delete set null,
  mode text not null check (mode in ('gym', 'home')),
  plan_name text not null,
  generation text not null default 'curated-rules',
  duration_budget_sec integer not null check (duration_budget_sec > 0),
  exercises jsonb not null,
  started_at timestamptz,
  completed_at timestamptz,
  updated_at timestamptz not null default now()
);

create index if not exists idx_workout_sessions_member on public.workout_sessions(member_id, completed_at desc);
create index if not exists idx_workout_sessions_gym_id on public.workout_sessions(gym_id);

create table if not exists public.equipment_events (
  id text primary key,
  gym_id uuid not null references public.gyms(id) on delete cascade,
  equipment_id text not null,
  previous_status text not null check (previous_status in ('available', 'occupied', 'unknown')),
  status text not null check (status in ('available', 'occupied', 'unknown')),
  reason text not null,
  mode text not null check (mode in ('live', 'recorded', 'mixed-demo', 'simulated')),
  occurred_at timestamptz not null default now()
);

create index if not exists idx_equipment_events_gym_time on public.equipment_events(gym_id, occurred_at desc);

alter table public.gyms enable row level security;
alter table public.gym_members enable row level security;
alter table public.gym_configs enable row level security;
alter table public.workout_sessions enable row level security;
alter table public.equipment_events enable row level security;

create policy "gymflow server full access" on public.gyms
  for all to authenticated
  using ( ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'gymflow_server' )
  with check ( ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'gymflow_server' );

create policy "gymflow server full access" on public.gym_members
  for all to authenticated
  using ( ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'gymflow_server' )
  with check ( ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'gymflow_server' );

create policy "gymflow server full access" on public.gym_configs
  for all to authenticated
  using ( ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'gymflow_server' )
  with check ( ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'gymflow_server' );

create policy "gymflow server full access" on public.workout_sessions
  for all to authenticated
  using ( ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'gymflow_server' )
  with check ( ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'gymflow_server' );

create policy "gymflow server full access" on public.equipment_events
  for all to authenticated
  using ( ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'gymflow_server' )
  with check ( ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'gymflow_server' );
