-- DO NOT RUN. Out of date: the live tables use reference / order_status /
-- stock_reserved. Running this can overwrite the live create_shop_order.
do $$ begin raise exception 'outdated migration, do not run'; end $$;

-- Boi Aranya shop order RPC. Owner applies in Supabase SQL editor.
-- Sale stays off in the app (SHOP_ENABLED=false) until owners enable it.
-- Assumptions: tables may already exist. This migration only creates
-- missing tables and adds missing columns. It never deletes data.
-- Expected existing tables: profiles, books, stock_ledger, audit_log,
-- payment_settings, delivery_settings, orders, order_items.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key, role text not null default 'customer');
create table if not exists public.books (
  id uuid primary key default gen_random_uuid(), slug text unique,
  title text, author text, list_price integer not null default 0,
  discount_percent integer not null default 0, stock integer not null default 0,
  status text not null default 'draft', source_type text not null default 'own_stock');
create table if not exists public.used_copies (
  id uuid primary key default gen_random_uuid(), book_id uuid references public.books(id),
  price integer not null default 0, stock integer not null default 0,
  status text not null default 'draft', source_type text not null default 'own_stock',
  condition text, defects text);
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(), order_code text unique,
  customer_name text, customer_email text, customer_phone text,
  customer_address text, area text, subtotal integer not null default 0,
  delivery_charge integer not null default 0, total integer not null default 0,
  payment_method text, payment_reference text, payment_status text not null default 'pending',
  status text not null default 'pending', idempotency_key text unique,
  created_at timestamptz not null default now());
create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(), order_id uuid references public.orders(id),
  book_id uuid, copy_id uuid, copy_type text, quantity integer not null default 1,
  unit_price integer not null default 0);
create table if not exists public.stock_ledger (
  id uuid primary key default gen_random_uuid(), book_id uuid, copy_id uuid,
  delta integer not null, reason text, order_id uuid,
  created_at timestamptz not null default now());
create table if not exists public.audit_log (
  id uuid primary key default gen_random_uuid(), actor uuid, action text,
  entity text, entity_id uuid, details jsonb,
  created_at timestamptz not null default now());
create table if not exists public.payment_settings (
  id integer primary key check (id = 1), manual_enabled boolean not null default false,
  bkash_number text, nagad_number text);
create table if not exists public.delivery_settings (
  id integer primary key check (id = 1), inside_dhaka integer not null default 60,
  outside_dhaka integer not null default 120);

alter table public.books add column if not exists slug text;
alter table public.books add column if not exists list_price integer not null default 0;
alter table public.books add column if not exists discount_percent integer not null default 0;
alter table public.books add column if not exists stock integer not null default 0;
alter table public.books add column if not exists status text not null default 'draft';
alter table public.books add column if not exists source_type text not null default 'own_stock';
alter table public.orders add column if not exists order_code text;
alter table public.orders add column if not exists idempotency_key text;
alter table public.orders add column if not exists payment_reference text;
alter table public.orders add column if not exists payment_status text not null default 'pending';
alter table public.payment_settings add column if not exists manual_enabled boolean not null default false;
alter table public.payment_settings add column if not exists bkash_number text;
alter table public.payment_settings add column if not exists nagad_number text;
create unique index if not exists orders_idempotency_key_uidx
  on public.orders(idempotency_key) where idempotency_key is not null;
create unique index if not exists orders_payment_reference_uidx
  on public.orders(payment_reference) where payment_reference is not null;

insert into public.payment_settings(id, manual_enabled) values (1, false)
  on conflict (id) do nothing;
insert into public.delivery_settings(id, inside_dhaka, outside_dhaka) values (1, 60, 120)
  on conflict (id) do nothing;

alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.profiles enable row level security;
-- Anon gets no direct order read. Guest create goes through the RPC only.
drop policy if exists orders_admin_read on public.orders;
create policy orders_admin_read on public.orders for select to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));
drop policy if exists profiles_own_read on public.profiles;
create policy profiles_own_read on public.profiles for select to authenticated
  using (id = auth.uid());

create or replace function public.create_shop_order(payload jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_customer jsonb := coalesce(payload->'customer', payload);
  v_items jsonb := coalesce(payload->'items', jsonb_build_array(jsonb_build_object(
    'book_id', payload->>'book_id', 'copy_id', payload->>'copy_id',
    'slug', payload->>'slug', 'copy_type', coalesce(payload->>'copy_type', payload->>'option_type', 'new'),
    'quantity', coalesce((payload->>'quantity')::int, 1))));
  v_item jsonb := v_items->0;
  v_name text := trim(coalesce(v_customer->>'name', ''));
  v_email text := trim(coalesce(v_customer->>'email', ''));
  v_phone text := regexp_replace(coalesce(v_customer->>'phone', ''), '[\s-]', '', 'g');
  v_address text := trim(coalesce(v_customer->>'address', ''));
  v_area text := coalesce(v_customer->>'area', '');
  v_method text := coalesce(payload->>'payment_method', '');
  v_ref text := nullif(trim(coalesce(payload->>'payment_reference', '')), '');
  v_idem text := nullif(trim(coalesce(payload->>'idempotency_key', '')), '');
  v_qty int := coalesce((v_item->>'quantity')::int, 1);
  v_copy_type text := coalesce(v_item->>'copy_type', 'new');
  v_book public.books%rowtype;
  v_copy public.used_copies%rowtype;
  v_price int; v_source text; v_delivery int; v_order public.orders%rowtype;
  v_manual boolean; v_number text;
begin
  if coalesce(payload->>'honeypot', payload->>'website', '') <> '' then
    return jsonb_build_object('ok', false, 'error', 'rate_limited'); end if;
  if v_idem is null then
    return jsonb_build_object('ok', false, 'error', 'invalid_customer'); end if;
  select * into v_order from public.orders where idempotency_key = v_idem;
  if found then
    return jsonb_build_object('ok', true, 'order_code', v_order.order_code,
      'status', v_order.status, 'subtotal', v_order.subtotal,
      'delivery_charge', v_order.delivery_charge, 'total', v_order.total,
      'payment_status', v_order.payment_status, 'message_key', 'order_exists'); end if;
  if length(v_name) < 2 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
     or v_phone !~ '^01[3-9][0-9]{8}$' or length(v_address) < 8
     or v_area not in ('inside_dhaka', 'outside_dhaka') or v_qty <> 1 then
    return jsonb_build_object('ok', false, 'error', 'invalid_customer'); end if;
  if v_ref is not null and exists (select 1 from public.orders where payment_reference = v_ref) then
    return jsonb_build_object('ok', false, 'error', 'duplicate_payment_reference'); end if;

  if v_copy_type = 'used' then
    select * into v_copy from public.used_copies
      where id = nullif(v_item->>'copy_id', '')::uuid for update;
    if not found or v_copy.status <> 'available' then
      return jsonb_build_object('ok', false, 'error', 'draft_not_orderable'); end if;
    if v_copy.stock < v_qty then
      return jsonb_build_object('ok', false, 'error', 'copy_reserved'); end if;
    v_price := v_copy.price; v_source := v_copy.source_type;
  else
    select * into v_book from public.books
      where (nullif(v_item->>'book_id', '') is not null and id = nullif(v_item->>'book_id', '')::uuid)
         or (nullif(v_item->>'slug', '') is not null and slug = v_item->>'slug')
      for update;
    if not found or v_book.status <> 'available' then
      return jsonb_build_object('ok', false, 'error', 'draft_not_orderable'); end if;
    if v_book.stock < v_qty then
      return jsonb_build_object('ok', false, 'error', 'out_of_stock'); end if;
    v_price := round(v_book.list_price * (100 - v_book.discount_percent) / 100.0);
    v_source := v_book.source_type;
  end if;

  if v_source = 'broker' and v_method = 'cod' then
    return jsonb_build_object('ok', false, 'error', 'payment_method_disabled'); end if;
  if v_method in ('bkash', 'nagad') then
    select manual_enabled,
      case when v_method = 'bkash' then bkash_number else nagad_number end
      into v_manual, v_number from public.payment_settings where id = 1;
    if not coalesce(v_manual, false) or v_number is null or v_ref is null then
      return jsonb_build_object('ok', false, 'error', 'payment_method_disabled'); end if;
  elsif v_method <> 'cod' then
    return jsonb_build_object('ok', false, 'error', 'payment_method_disabled'); end if;

  select case when v_area = 'outside_dhaka' then outside_dhaka else inside_dhaka end
    into v_delivery from public.delivery_settings where id = 1;
  v_delivery := coalesce(v_delivery, case when v_area = 'outside_dhaka' then 120 else 60 end);

  insert into public.orders(order_code, customer_name, customer_email, customer_phone,
    customer_address, area, subtotal, delivery_charge, total, payment_method,
    payment_reference, payment_status, status, idempotency_key)
  values ('BA-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 8)),
    v_name, v_email, v_phone, v_address, v_area, v_price, v_delivery,
    v_price + v_delivery, v_method, v_ref, 'pending', 'pending', v_idem)
  returning * into v_order;

  insert into public.order_items(order_id, book_id, copy_id, copy_type, quantity, unit_price)
  values (v_order.id, v_book.id, v_copy.id, v_copy_type, v_qty, v_price);

  if v_copy_type = 'used' then
    update public.used_copies set stock = stock - v_qty where id = v_copy.id;
  else
    update public.books set stock = stock - v_qty where id = v_book.id;
  end if;
  insert into public.stock_ledger(book_id, copy_id, delta, reason, order_id)
  values (v_book.id, v_copy.id, -v_qty, 'order_reserve', v_order.id);
  insert into public.audit_log(actor, action, entity, entity_id, details)
  values (auth.uid(), 'order_created', 'orders', v_order.id,
    jsonb_build_object('payment_method', v_method, 'total', v_order.total));

  return jsonb_build_object('ok', true, 'order_code', v_order.order_code,
    'status', v_order.status, 'subtotal', v_order.subtotal,
    'delivery_charge', v_order.delivery_charge, 'total', v_order.total,
    'payment_status', v_order.payment_status, 'message_key', 'order_created');
end $$;

create or replace function public.cancel_shop_order(p_order_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_order public.orders%rowtype; v_item public.order_items%rowtype;
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and role = 'admin') then
    return jsonb_build_object('ok', false, 'error', 'forbidden'); end if;
  select * into v_order from public.orders where id = p_order_id for update;
  if not found or v_order.status not in ('pending', 'confirmed', 'payment_pending') then
    return jsonb_build_object('ok', false, 'error', 'not_cancellable'); end if;
  for v_item in select * from public.order_items where order_id = p_order_id loop
    if v_item.copy_id is not null then
      update public.used_copies set stock = stock + v_item.quantity where id = v_item.copy_id;
    elsif v_item.book_id is not null then
      update public.books set stock = stock + v_item.quantity where id = v_item.book_id;
    end if;
    insert into public.stock_ledger(book_id, copy_id, delta, reason, order_id)
    values (v_item.book_id, v_item.copy_id, v_item.quantity, 'order_cancel_release', p_order_id);
  end loop;
  update public.orders set status = 'cancelled' where id = p_order_id;
  insert into public.audit_log(actor, action, entity, entity_id)
  values (auth.uid(), 'order_cancelled', 'orders', p_order_id);
  return jsonb_build_object('ok', true, 'status', 'cancelled');
end $$;

create or replace function public.verify_shop_payment(p_order_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and role = 'admin') then
    return jsonb_build_object('ok', false, 'error', 'forbidden'); end if;
  update public.orders set payment_status = 'verified', status = 'confirmed'
    where id = p_order_id and payment_status = 'pending';
  if not found then return jsonb_build_object('ok', false, 'error', 'not_pending'); end if;
  insert into public.audit_log(actor, action, entity, entity_id)
  values (auth.uid(), 'payment_verified', 'orders', p_order_id);
  return jsonb_build_object('ok', true, 'payment_status', 'verified');
end $$;

revoke all on function public.create_shop_order(jsonb) from public;
grant execute on function public.create_shop_order(jsonb) to anon, authenticated;
revoke all on function public.cancel_shop_order(uuid) from public;
grant execute on function public.cancel_shop_order(uuid) to authenticated;
revoke all on function public.verify_shop_payment(uuid) from public;
grant execute on function public.verify_shop_payment(uuid) to authenticated;
