-- Owner accounts for the hosted product. Password hashes and ownership stay server-side.
create table if not exists public.gym_owners (
  id uuid primary key,
  email text not null unique check (char_length(email) between 3 and 254),
  display_name text not null check (char_length(display_name) between 1 and 80),
  password_hash text not null,
  gym_id uuid references public.gyms(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_gym_owners_gym_id on public.gym_owners(gym_id);
alter table public.gym_owners enable row level security;

create policy "gymflow server full access" on public.gym_owners
  for all to authenticated
  using (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'gymflow_server')
  with check (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'gymflow_server');
