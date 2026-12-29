create table if not exists public.app_devices (
  device_id text primary key,
  platform text not null default 'pwa',
  version text,
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now()
);
alter table public.app_devices enable row level security;
drop policy if exists app_devices_insert on public.app_devices;
create policy app_devices_insert on public.app_devices for insert to anon, authenticated with check (true);
drop policy if exists app_devices_update on public.app_devices;
create policy app_devices_update on public.app_devices for update to anon, authenticated using (true) with check (true);
drop policy if exists app_devices_select_admin on public.app_devices;
create policy app_devices_select_admin on public.app_devices for select to authenticated using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));
