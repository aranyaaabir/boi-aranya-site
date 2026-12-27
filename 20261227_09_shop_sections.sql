-- Admin-controlled shop sections: custom collections, banners, coupons,
-- built-in section toggles. Run once in Supabase SQL editor (owner/admin).
-- Safe to re-run: create-if-not-exists + policy replace, no data deleted.
-- Public read = active + inside date window only. Coupons are NEVER
-- publicly readable; customers validate a code through ba_coupon_quote().
-- Rollback:
--   drop function if exists public.ba_coupon_redeem(text,int,int,text,text);
--   drop function if exists public.ba_coupon_quote(text,int,int);
--   drop function if exists public.ba_coupon_discount(text,int,int,int,int,int);
--   drop table if exists public.shop_coupon_redemptions;
--   drop table if exists public.shop_coupons;
--   drop table if exists public.shop_banners;
--   drop table if exists public.shop_collection_books;
--   drop table if exists public.shop_collections;
--   drop table if exists public.shop_settings;
--   alter table public.orders drop column if exists coupon_code,
--     drop column if exists coupon_discount;

create extension if not exists pgcrypto;

-- Built-in section switches: deals_enabled, popular_enabled,
-- banner_enabled, coupon_enabled (jsonb true/false).
create table if not exists public.shop_settings (
  key text primary key check (key ~ '^[a-z_]{3,40}$'),
  value jsonb not null default 'true'::jsonb,
  updated_at timestamptz not null default now()
);
insert into public.shop_settings (key, value) values
  ('deals_enabled', 'true'::jsonb),
  ('popular_enabled', 'true'::jsonb),
  ('banner_enabled', 'true'::jsonb),
  ('coupon_enabled', 'true'::jsonb),
  ('shop_open', 'true'::jsonb),
  ('cod_enabled', 'true'::jsonb),
  ('qr_enabled', 'true'::jsonb),
  ('delivery_inside', '60'::jsonb),
  ('delivery_outside', '120'::jsonb),
  ('free_delivery_threshold', '0'::jsonb),
  ('shop_notice', '""'::jsonb),
  ('maintenance_message', '""'::jsonb),
  ('banner_order', '1'::jsonb),
  ('deals_order', '2'::jsonb),
  ('collections_order', '3'::jsonb),
  ('popular_order', '4'::jsonb)
on conflict (key) do nothing;

create table if not exists public.shop_collections (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{0,80}$'),
  title text not null check (char_length(trim(title)) between 1 and 120),
  subtitle text check (subtitle is null or char_length(subtitle) <= 240),
  is_active boolean not null default false,
  sort_order integer not null default 0,
  starts_at timestamptz,
  ends_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or starts_at is null or ends_at > starts_at)
);

-- book_slug (not book_id): shop cards are slug-keyed everywhere; a book
-- removed from the catalogue simply drops out of the rendered section.
create table if not exists public.shop_collection_books (
  collection_id uuid not null references public.shop_collections(id) on delete cascade,
  book_slug text not null check (book_slug ~ '^[a-z0-9][a-z0-9-]{0,120}$'),
  sort_order integer not null default 0,
  primary key (collection_id, book_slug)
);

create table if not exists public.shop_banners (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) between 1 and 140),
  subtitle text check (subtitle is null or char_length(subtitle) <= 260),
  image_url text check (image_url is null or image_url ~ '^(https://|/assets/)'),
  link_url text check (link_url is null or link_url ~ '^(https://|/shop/)'),
  book_slug text check (book_slug is null or book_slug ~ '^[a-z0-9][a-z0-9-]{0,120}$'),
  is_active boolean not null default false,
  sort_order integer not null default 0,
  starts_at timestamptz,
  ends_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or starts_at is null or ends_at > starts_at)
);

create table if not exists public.shop_coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9][A-Z0-9-]{2,31}$'),
  title text check (title is null or char_length(title) <= 140),
  discount_type text not null default 'percent'
    check (discount_type in ('percent', 'fixed', 'free_delivery')),
  discount_value integer not null default 0 check (discount_value >= 0),
  min_subtotal integer not null default 0 check (min_subtotal >= 0),
  max_discount integer check (max_discount is null or max_discount > 0),
  usage_limit integer check (usage_limit is null or usage_limit > 0),
  per_phone_limit integer not null default 1 check (per_phone_limit > 0),
  used_count integer not null default 0 check (used_count >= 0),
  is_active boolean not null default false,
  starts_at timestamptz,
  ends_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (discount_type <> 'percent' or discount_value between 1 and 90),
  check (discount_type <> 'fixed' or discount_value > 0),
  check (ends_at is null or starts_at is null or ends_at > starts_at)
);

create table if not exists public.shop_coupon_redemptions (
  id uuid primary key default gen_random_uuid(),
  coupon_id uuid not null references public.shop_coupons(id) on delete cascade,
  order_reference text not null,
  phone text,
  discount_amount integer not null default 0 check (discount_amount >= 0),
  created_at timestamptz not null default now(),
  unique (coupon_id, order_reference)
);

alter table public.orders add column if not exists coupon_code text;
alter table public.orders add column if not exists coupon_discount integer not null default 0;

-- RLS ------------------------------------------------------------------
-- Admin = profiles.role 'admin' (same rule as authors migration 08).
alter table public.shop_settings enable row level security;
alter table public.shop_collections enable row level security;
alter table public.shop_collection_books enable row level security;
alter table public.shop_banners enable row level security;
alter table public.shop_coupons enable row level security;
alter table public.shop_coupon_redemptions enable row level security;

drop policy if exists shop_settings_public_read on public.shop_settings;
create policy shop_settings_public_read on public.shop_settings
  for select to anon, authenticated using (true);

drop policy if exists shop_collections_public_read on public.shop_collections;
create policy shop_collections_public_read on public.shop_collections
  for select to anon, authenticated
  using (is_active
         and (starts_at is null or starts_at <= now())
         and (ends_at is null or ends_at > now()));

drop policy if exists shop_collection_books_public_read on public.shop_collection_books;
create policy shop_collection_books_public_read on public.shop_collection_books
  for select to anon, authenticated
  using (exists (select 1 from public.shop_collections c
                 where c.id = collection_id and c.is_active
                   and (c.starts_at is null or c.starts_at <= now())
                   and (c.ends_at is null or c.ends_at > now())));

drop policy if exists shop_banners_public_read on public.shop_banners;
create policy shop_banners_public_read on public.shop_banners
  for select to anon, authenticated
  using (is_active
         and (starts_at is null or starts_at <= now())
         and (ends_at is null or ends_at > now()));

-- Admin full access on every table above (coupons/redemptions included).
do $$
declare t text;
begin
  foreach t in array array['shop_settings','shop_collections',
      'shop_collection_books','shop_banners','shop_coupons',
      'shop_coupon_redemptions'] loop
    execute format('drop policy if exists %I on public.%I', t || '_admin_all', t);
    execute format(
      'create policy %I on public.%I for all to authenticated '
      'using (exists (select 1 from public.profiles p '
      'where p.id = auth.uid() and p.role = ''admin'')) '
      'with check (exists (select 1 from public.profiles p '
      'where p.id = auth.uid() and p.role = ''admin''))',
      t || '_admin_all', t);
  end loop;
end $$;

grant select on public.shop_settings, public.shop_collections,
  public.shop_collection_books, public.shop_banners to anon, authenticated;
grant insert, update, delete on public.shop_settings, public.shop_collections,
  public.shop_collection_books, public.shop_banners, public.shop_coupons,
  public.shop_coupon_redemptions to authenticated;
grant select on public.shop_coupons, public.shop_coupon_redemptions to authenticated;
-- No anon grant on coupons: codes cannot be listed or guessed by reading.

-- Coupon maths (pure, shared by quote + redeem + order RPC) -------------
create or replace function public.ba_coupon_discount(
  p_type text, p_value int, p_max_discount int,
  p_subtotal int, p_delivery int)
returns int language sql immutable as $$
  select greatest(0, least(
    coalesce(p_subtotal, 0) + coalesce(p_delivery, 0),
    case p_type
      when 'percent' then least(
        round(coalesce(p_subtotal,0) * p_value / 100.0)::int,
        coalesce(p_max_discount, 2147483647))
      when 'fixed' then least(p_value,
        coalesce(p_max_discount, 2147483647))
      when 'free_delivery' then coalesce(p_delivery, 0)
      else 0 end));
$$;

-- Customer-facing validation. Returns discount only, never the coupon row.
create or replace function public.ba_coupon_quote(
  p_code text, p_subtotal int, p_delivery int)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare c public.shop_coupons%rowtype; v_code text;
begin
  v_code := upper(trim(coalesce(p_code, '')));
  if v_code !~ '^[A-Z0-9][A-Z0-9-]{2,31}$' then
    return jsonb_build_object('ok', false, 'error', 'coupon_invalid');
  end if;
  if exists (select 1 from public.shop_settings
             where key = 'coupon_enabled' and value = 'false'::jsonb) then
    return jsonb_build_object('ok', false, 'error', 'coupon_disabled');
  end if;
  select * into c from public.shop_coupons where code = v_code;
  if not found or not c.is_active
     or (c.starts_at is not null and c.starts_at > now())
     or (c.ends_at is not null and c.ends_at <= now()) then
    return jsonb_build_object('ok', false, 'error', 'coupon_invalid');
  end if;
  if coalesce(p_subtotal, 0) < c.min_subtotal then
    return jsonb_build_object('ok', false, 'error', 'coupon_min_subtotal',
      'min_subtotal', c.min_subtotal);
  end if;
  if c.usage_limit is not null and c.used_count >= c.usage_limit then
    return jsonb_build_object('ok', false, 'error', 'coupon_exhausted');
  end if;
  return jsonb_build_object('ok', true, 'code', c.code, 'title', c.title,
    'discount_type', c.discount_type, 'discount_value', c.discount_value,
    'max_discount', c.max_discount, 'min_subtotal', c.min_subtotal,
    'discount', public.ba_coupon_discount(c.discount_type, c.discount_value,
      c.max_discount, p_subtotal, p_delivery),
    'ends_at', c.ends_at);
end $$;

-- Atomic redeem: call INSIDE the order RPC, after subtotal/delivery are
-- computed from database prices, before inserting the order. It locks the
-- coupon row, enforces total + per-phone limits, records the redemption
-- and returns the discount to subtract from the order total.
-- Integration (live create_shop_order / create_shop_order_items source is
-- not in the repo, so this migration cannot patch it blind):
--   v_coupon := public.ba_coupon_redeem(payload->>'coupon_code',
--     v_subtotal, v_delivery, v_phone, v_idempotency_key);
--   if not (v_coupon->>'ok')::boolean then
--     return jsonb_build_object('ok', false, 'error', v_coupon->>'error');
--   end if;
--   v_discount := (v_coupon->>'discount')::int;
--   -- insert order with total = v_subtotal + v_delivery - v_discount,
--   -- coupon_code = payload->>'coupon_code', coupon_discount = v_discount
-- Until that patch is live, keep Cloudflare env SHOP_COUPON_ENABLED unset:
-- the order Functions then refuse coupon orders instead of charging full
-- price silently. Idempotent per order_reference (same key = same result).
create or replace function public.ba_coupon_redeem(
  p_code text, p_subtotal int, p_delivery int,
  p_phone text, p_order_reference text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare c public.shop_coupons%rowtype; v_code text; v_discount int;
        v_existing int; v_phone_count int;
begin
  v_code := upper(trim(coalesce(p_code, '')));
  if v_code = '' then
    return jsonb_build_object('ok', true, 'discount', 0);
  end if;
  select * into c from public.shop_coupons where code = v_code for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'coupon_invalid');
  end if;
  select discount_amount into v_existing
    from public.shop_coupon_redemptions
   where coupon_id = c.id and order_reference = p_order_reference;
  if found then
    return jsonb_build_object('ok', true, 'discount', v_existing,
      'duplicate', true);
  end if;
  if not c.is_active
     or (c.starts_at is not null and c.starts_at > now())
     or (c.ends_at is not null and c.ends_at <= now())
     or coalesce(p_subtotal, 0) < c.min_subtotal
     or (c.usage_limit is not null and c.used_count >= c.usage_limit) then
    return jsonb_build_object('ok', false, 'error', 'coupon_invalid');
  end if;
  if p_phone is not null and trim(p_phone) <> '' then
    select count(*) into v_phone_count
      from public.shop_coupon_redemptions
     where coupon_id = c.id and phone = trim(p_phone);
    if v_phone_count >= c.per_phone_limit then
      return jsonb_build_object('ok', false, 'error', 'coupon_phone_limit');
    end if;
  end if;
  v_discount := public.ba_coupon_discount(c.discount_type, c.discount_value,
    c.max_discount, p_subtotal, p_delivery);
  insert into public.shop_coupon_redemptions
    (coupon_id, order_reference, phone, discount_amount)
  values (c.id, p_order_reference, nullif(trim(coalesce(p_phone,'')), ''),
    v_discount);
  update public.shop_coupons
     set used_count = used_count + 1, updated_at = now()
   where id = c.id;
  return jsonb_build_object('ok', true, 'discount', v_discount);
end $$;

revoke all on function public.ba_coupon_quote(text,int,int) from public;
grant execute on function public.ba_coupon_quote(text,int,int)
  to anon, authenticated;
revoke all on function public.ba_coupon_redeem(text,int,int,text,text)
  from public, anon, authenticated;
-- redeem is called only from inside the security-definer order RPC.
