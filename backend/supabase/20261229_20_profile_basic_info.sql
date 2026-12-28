-- Boi Aranya profile basic info: name + private phone/dob/gender.
-- Owner runs once in Supabase SQL editor (project boi-aranya) BEFORE
-- deploying the basic-info client patch. Safe to re-run.
-- Privacy: row-level security lets a signed-in user read/write only
-- their own row. Anon gets nothing. Role/super-admin columns are not
-- writable through these policies' intended columns, and the existing
-- profiles_block_admin_escalation trigger still guards role changes.
-- Rollback: drop the four policies below; columns can stay (harmless).

alter table public.profiles add column if not exists full_name text;
alter table public.profiles add column if not exists phone text;
alter table public.profiles add column if not exists dob date;
alter table public.profiles add column if not exists gender text;
alter table public.profiles add column if not exists address text;
alter table public.profiles add column if not exists updated_at timestamptz not null default now();

alter table public.profiles enable row level security;

drop policy if exists profiles_own_read on public.profiles;
create policy profiles_own_read on public.profiles
  for select to authenticated using (id = auth.uid());

drop policy if exists profiles_own_insert on public.profiles;
create policy profiles_own_insert on public.profiles
  for insert to authenticated with check (id = auth.uid());

drop policy if exists profiles_own_update on public.profiles;
create policy profiles_own_update on public.profiles
  for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- Verify (run after, expect the columns listed):
-- select column_name from information_schema.columns
--  where table_schema='public' and table_name='profiles'
--    and column_name in ('full_name','phone','dob','gender','address');

-- Column guard: signed-in users may write only basic-info columns,
-- never role / is_super_admin. Admin role changes go through the
-- existing security-definer RPC / SQL editor, unaffected by this.
revoke insert, update on public.profiles from authenticated;
grant insert (id, full_name, phone, dob, gender, address, updated_at)
  on public.profiles to authenticated;
grant update (full_name, phone, dob, gender, address, updated_at)
  on public.profiles to authenticated;
