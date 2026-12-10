-- Shared real-time snapshot cache for multi-instance / serverless deployments.
create table if not exists public.relay_snapshots (
  gym_id uuid primary key references public.gyms(id) on delete cascade,
  snapshot jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.relay_snapshots enable row level security;

create policy "gymflow server full access" on public.relay_snapshots
  for all to authenticated
  using ( ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'gymflow_server' )
  with check ( ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'gymflow_server' );
