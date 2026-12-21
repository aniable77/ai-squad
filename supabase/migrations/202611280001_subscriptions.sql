-- Combinze monthly subscription entitlements.
-- Apply only after reviewing in the Combinze Supabase project.
create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  stripe_customer_id text,
  stripe_subscription_id text not null unique,
  stripe_price_id text,
  status text not null,
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists subscriptions_user_id_idx on public.subscriptions(user_id);

alter table public.subscriptions enable row level security;

-- Remove automatic/default client grants. RLS does not replace table privileges.
revoke all on table public.subscriptions from public, anon, authenticated, service_role;

-- A signed-in user may read only their own row through the RLS policy below.
grant select on table public.subscriptions to authenticated;

-- The webhook service needs only the operations required for upsert/read.
grant select, insert, update on table public.subscriptions to service_role;


drop policy if exists "Users can read their own subscription" on public.subscriptions;
create policy "Users can read their own subscription"
  on public.subscriptions for select
  to authenticated
  using (auth.uid() = user_id);

-- No client insert/update/delete policies: only the server-side webhook service role writes billing state.
