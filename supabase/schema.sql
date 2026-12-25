-- Enable anonymous sign-ins in Supabase Auth before opening the app.
create table if not exists public.shop_ledgers (
  owner uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  entries jsonb not null check (jsonb_typeof(entries) = 'array'),
  revision integer not null default 0 check (revision >= 0)
);
alter table public.shop_ledgers enable row level security;
revoke all on public.shop_ledgers from anon, authenticated;
grant select, insert, update on public.shop_ledgers to authenticated;
drop policy if exists own_shop on public.shop_ledgers;
create policy own_shop on public.shop_ledgers to authenticated
  using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
