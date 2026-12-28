-- Order total column fix 2026-12-28. Run AFTER 16.
-- Live evidence: fake slug -> draft_not_orderable, qty99 ->
-- out_of_stock (base RPC + reason mapping work), stock 3, coupon
-- quote ok, yet qty2 coupon order fails generic twice. The only
-- unmapped raise left is ba_apply_coupon_delivery's static
--   update orders set delivery_charge=..., total=...,
--     coupon_code=..., coupon_discount=... where reference=...
-- Live orders uses reference/order_status (admin-orders.js) and
-- total_amount/grand_total variants (admin-settings.js, lookup
-- SQL14): if `total` (or coupon_*) is absent, that UPDATE raises
-- 42703, rolls back order+stock+coupon, rpcReason returns null,
-- shop shows the generic message. SQL16 already hit the same
-- class of bug (shop_coupons.description missing).
-- Fix: add coupon columns if missing; update whichever total /
-- delivery columns actually exist, matched by whichever reference
-- column exists. No data changed except the order being placed.

alter table public.orders add column if not exists coupon_code text;
alter table public.orders add column if not exists coupon_discount integer not null default 0;
alter table public.shop_coupons add column if not exists description text;

create or replace function public.ba_apply_coupon_delivery(
  p_result jsonb, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_ref text; v_ref_is_id boolean := false;
  v_subtotal int; v_delivery int; v_orig_delivery int; v_total int;
  v_area text; v_inside int; v_outside int; v_new_delivery int;
  v_coupon jsonb; v_discount int := 0; v_code text; v_updated int := 0;
  v_set text := ''; v_col text;
begin
  if coalesce((p_result->>'ok')::boolean, false) is not true
     or p_result->>'message_key' = 'order_exists' then
    return p_result;
  end if;
  v_ref := coalesce(nullif(p_result->>'reference',''),
    nullif(p_result->>'order_code',''),
    nullif(p_result->>'order_reference',''),
    nullif(p_result->>'code',''),
    nullif(p_result->>'order_number',''));
  if v_ref is null then
    v_ref := nullif(p_result->>'id','');
    v_ref_is_id := v_ref is not null;
  end if;
  v_delivery := coalesce(public.ba_jsonb_money(p_result,
    'delivery_charge','delivery'), 0);
  v_orig_delivery := v_delivery;
  v_total := public.ba_jsonb_money(p_result,
    'total','total_amount','grand_total');
  v_subtotal := public.ba_jsonb_money(p_result,
    'subtotal','sub_total','items_subtotal');
  if v_subtotal is null then
    v_subtotal := greatest(0, coalesce(v_total, 0) - v_delivery);
  end if;
  if v_total is null then v_total := v_subtotal + v_delivery; end if;
  v_area := coalesce(p_payload->>'area', p_payload->>'delivery_zone',
    p_payload->'customer'->>'area',
    p_payload->'customer'->>'delivery_zone', '');
  select coalesce((select case when (value#>>'{}') ~ '^-?[0-9]+(\.[0-9]+)?$'
      then round((value#>>'{}')::numeric)::int end from shop_settings
    where key='delivery_inside'),60),
    coalesce((select case when (value#>>'{}') ~ '^-?[0-9]+(\.[0-9]+)?$'
      then round((value#>>'{}')::numeric)::int end from shop_settings
    where key='delivery_outside'),120)
    into v_inside, v_outside;
  v_new_delivery := case when v_area like '%outside%' then v_outside
    else v_inside end;
  v_total := v_total - v_delivery + v_new_delivery;
  v_delivery := v_new_delivery;
  v_code := nullif(upper(trim(coalesce(p_payload->>'coupon_code',''))),'');
  if v_code is not null then
    v_coupon := public.ba_coupon_redeem(v_code, v_subtotal, v_delivery,
      coalesce(p_payload->>'phone', p_payload->'customer'->>'phone', ''),
      coalesce(v_ref, p_payload->>'idempotency_key',''));
    if coalesce((v_coupon->>'ok')::boolean,false) is not true then
      raise exception 'coupon_rejected:%', coalesce(v_coupon->>'error','coupon_invalid');
    end if;
    v_discount := coalesce(public.ba_jsonb_money(v_coupon,'discount'),0);
    v_total := greatest(0, v_total - v_discount);
  end if;
  if v_ref is not null then
    -- Dynamic SET: only columns that exist live. Values are ints /
    -- coupon code from payload, passed as parameters, never inlined.
    foreach v_col in array array['delivery_charge','delivery_fee'] loop
      if exists (select 1 from information_schema.columns
                 where table_schema='public' and table_name='orders'
                   and column_name=v_col) then
        v_set := v_set || format('%I = $1, ', v_col);
      end if;
    end loop;
    foreach v_col in array array['total','total_amount','grand_total'] loop
      if exists (select 1 from information_schema.columns
                 where table_schema='public' and table_name='orders'
                   and column_name=v_col) then
        v_set := v_set || format('%I = $2, ', v_col);
      end if;
    end loop;
    v_set := v_set || 'coupon_code = $3, coupon_discount = $4';
    execute format(
      'update public.orders o set %s where '
      'coalesce(to_jsonb(o)->>''reference'', to_jsonb(o)->>''order_code'', '
      'to_jsonb(o)->>''code'', to_jsonb(o)->>''order_number'', '
      'to_jsonb(o)->>''id'') = $5 or to_jsonb(o)->>''id'' = $5', v_set)
      using v_delivery, v_total, v_code, v_discount, v_ref;
    get diagnostics v_updated = row_count;
  end if;
  if v_updated = 0 and (v_code is not null
       or v_new_delivery <> v_orig_delivery) then
    raise exception 'coupon_rejected:coupon_order_update_failed';
  end if;
  return p_result || jsonb_build_object('delivery_charge', v_delivery,
    'coupon_code', v_code, 'coupon_discount', v_discount, 'total', v_total)
    || case when v_ref is not null and not v_ref_is_id
         then jsonb_build_object('reference', v_ref,
           'order_code', coalesce(p_result->>'order_code', v_ref))
         else '{}'::jsonb end;
end $$;

revoke all on function public.ba_apply_coupon_delivery(jsonb,jsonb)
  from public, anon, authenticated;

-- Diagnostic + verify, no order placed: exact live orders columns,
-- coupon quote at failing amounts, wrapper grants.
select
  (select string_agg(column_name, ',' order by ordinal_position)
     from information_schema.columns
    where table_schema='public' and table_name='orders') as orders_columns,
  public.ba_coupon_quote('NEWDEC26', 1528, 60) as newdec26_quote,
  has_function_privilege('anon',
    'public.create_shop_order_items(jsonb)', 'execute') as anon_cart_rpc,
  has_function_privilege('authenticated',
    'public.create_shop_order_items(jsonb)', 'execute') as auth_cart_rpc;
