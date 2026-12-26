-- Admin existing-book edit + stock update (Books & Stock panel).
-- Run once in the Supabase SQL editor if admin PATCH on public.books
-- returns no rows (RLS). Safe to re-run.

alter table public.books enable row level security;

drop policy if exists books_admin_select on public.books;
create policy books_admin_select on public.books
  for select to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));

drop policy if exists books_admin_update on public.books;
create policy books_admin_update on public.books
  for update to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'))
  with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));

-- New/old select in admin stock-add / book edit:
alter table public.books add column if not exists copy_type text not null default 'new';


