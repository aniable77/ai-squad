-- STAGING ONLY: schema-only test fixture for account deletion acceptance.
-- Apply only to Supabase project dkpxnlfzmpbszodjfljl (combinze-staging).
-- This file intentionally contains no production user data and no admin_members rows.

create table public.admin_members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.conversations (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'New chat',
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint conversations_payload_size check (pg_column_size(payload) <= 262144)
);

create table public.projects (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) >= 1 and char_length(name) <= 60),
  description text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.squad_memories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  content text not null check (char_length(content) >= 1 and char_length(content) <= 500),
  source text not null default 'user-approved' check (source in ('user-approved','edited')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index conversations_user_updated_idx
  on public.conversations (user_id, updated_at desc);
create index projects_user_updated_idx
  on public.projects (user_id, updated_at desc);
create index squad_memories_user_updated_idx
  on public.squad_memories (user_id, updated_at desc);

alter table public.admin_members enable row level security;
alter table public.conversations enable row level security;
alter table public.projects enable row level security;
alter table public.squad_memories enable row level security;

create policy "Admins can read own admin membership"
  on public.admin_members for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can create their own conversations"
  on public.conversations for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "Users can delete their own conversations"
  on public.conversations for delete to authenticated
  using ((select auth.uid()) = user_id);
create policy "Users can read their own conversations"
  on public.conversations for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Users can update their own conversations"
  on public.conversations for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can create own projects"
  on public.projects for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "Users can delete own projects"
  on public.projects for delete to authenticated
  using ((select auth.uid()) = user_id);
create policy "Users can read own projects"
  on public.projects for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Users can update own projects"
  on public.projects for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can create own squad memories"
  on public.squad_memories for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "Users can delete own squad memories"
  on public.squad_memories for delete to authenticated
  using ((select auth.uid()) = user_id);
create policy "Users can read own squad memories"
  on public.squad_memories for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Users can update own squad memories"
  on public.squad_memories for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

grant select on public.admin_members to authenticated;
grant select, insert, update, delete on public.conversations to authenticated;
grant select, insert, update, delete on public.projects to authenticated;
grant select, insert, update, delete on public.squad_memories to authenticated;

notify pgrst, 'reload schema';
