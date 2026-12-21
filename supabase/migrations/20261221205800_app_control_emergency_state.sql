create table if not exists public.app_control (
  id boolean primary key default true check (id = true),
  emergency_shutdown boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.app_control enable row level security;

drop policy if exists "Public can read emergency status" on public.app_control;
create policy "Public can read emergency status"
  on public.app_control
  for select
  to anon, authenticated
  using (true);

drop policy if exists "Admins can update emergency status" on public.app_control;
create policy "Admins can update emergency status"
  on public.app_control
  for update
  to authenticated
  using (exists (
    select 1 from public.admin_members am
    where am.user_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.admin_members am
    where am.user_id = (select auth.uid())
  ));

grant select on public.app_control to anon, authenticated;
grant update on public.app_control to authenticated;

insert into public.app_control (id, emergency_shutdown)
values (true, false)
on conflict (id) do nothing;
