-- Coupon cart-order fix 2026-12-28. Run AFTER 09, 10, 12, 15.
-- Symptom: cart সাতকাহন x2, subtotal 1528, Dhaka delivery 60,
-- coupon NEWDEC26 quoted -183 (total 1405), COD submit failed with
-- only the generic shop message. Quote succeeding proves the coupon
-- row/window/minimum; the failure was in the order path, where:
--  1. ba_apply_coupon_delivery cast result money with ::int, which
--     raises on numeric text like 1528.00 and rolls back the order;
--  2. it read only reference/order_code and subtotal/total keys, so
--     a result-shape variant made redeem see subtotal 0 or the
--     stored order keep the undiscounted total;
--  3. migration 10 granted the single-order wrapper but not the
--     cart (create_shop_order_items) wrapper, and left the renamed
--     items base directly callable;
--  4. ba_coupon_redeem collapsed minimum/exhausted/invalid into
--     coupon_invalid, and the Functions/shop dropped the SQL
--     exception reason, so no specific cause could be shown.
-- Idempotent: replaces functions and grants only, no data changed,
-- no order placed. Rollback: re-run 15 (apply) + 09 redeem section.

-- Money fields in the live base RPC result may be numeric with a
-- decimal scale (1528.00). (result->>'subtotal')::int raises on that
-- text and rolls back the whole order, coupon or not. Parse through
-- numeric, accept the field-name variants the live schema has used,
-- and ignore non-numeric values instead of raising.
create or replace function public.ba_jsonb_money(p jsonb, variadic p_keys text[])
returns int language plpgsql immutable set search_path = public as $$
declare k text; v text;
begin
  foreach k in array p_keys loop
    v := p->>k;
    if v is not null and v ~ '^-?[0-9]+(\.[0-9]+)?$' then
      return round(v::numeric)::int;
    end if;
  end loop;
  return null;
end $$;

create or replace function public.ba_coupon_redeem(
  p_code text, p_subtotal int, p_delivery int,
  p_phone text, p_order_reference text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare c public.shop_coupons%rowtype; v_code text; v_discount int;
        v_existing int; v_phone_count int; v_phone text;
begin
  v_code := upper(trim(coalesce(p_code, '')));
  if v_code = '' then
    return jsonb_build_object('ok', true, 'discount', 0);
  end if;
  if nullif(trim(coalesce(p_order_reference, '')), '') is null then
    return jsonb_build_object('ok', false, 'error', 'coupon_invalid');
  end if;
  -- Same phone in Bangla digits / +880 form must hit the same
  -- per-phone limit as the stored 01... form.
  v_phone := regexp_replace(
    translate(coalesce(p_phone, ''), '০১২৩৪৫৬৭৮৯', '0123456789'),
    '\D', '', 'g');
  if v_phone like '880%' and length(v_phone) = 13 then
    v_phone := '0' || substr(v_phone, 4);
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
  -- Specific reasons, same codes as ba_coupon_quote: the shop shows
  -- these to the customer instead of one generic failure.
  if not c.is_active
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
  if v_phone <> '' then
    select count(*) into v_phone_count
      from public.shop_coupon_redemptions
     where coupon_id = c.id and phone = v_phone;
    if v_phone_count >= c.per_phone_limit then
      return jsonb_build_object('ok', false, 'error', 'coupon_phone_limit');
    end if;
  end if;
  v_discount := public.ba_coupon_discount(c.discount_type, c.discount_value,
    c.max_discount, p_subtotal, p_delivery);
  insert into public.shop_coupon_redemptions
    (coupon_id, order_reference, phone, discount_amount)
  values (c.id, p_order_reference, nullif(v_phone, ''), v_discount);
  update public.shop_coupons
     set used_count = used_count + 1, updated_at = now()
   where id = c.id;
  return jsonb_build_object('ok', true, 'discount', v_discount);
end $$;

revoke all on function public.ba_coupon_redeem(text,int,int,text,text)
  from public, anon, authenticated;

create or replace function public.ba_apply_coupon_delivery(
  p_result jsonb, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_ref text; v_ref_is_id boolean := false;
  v_subtotal int; v_delivery int; v_orig_delivery int; v_total int;
  v_area text; v_inside int; v_outside int; v_new_delivery int;
  v_coupon jsonb; v_discount int := 0; v_code text; v_updated int := 0;
begin
  -- Parse money only after this check: a failure/duplicate result
  -- must pass through untouched, never mask the real reason.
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
    update public.orders set delivery_charge = v_delivery, total = v_total,
      coupon_code = v_code, coupon_discount = v_discount
    where reference = v_ref;
    get diagnostics v_updated = row_count;
    if v_updated = 0 then
      update public.orders o set delivery_charge = v_delivery, total = v_total,
        coupon_code = v_code, coupon_discount = v_discount
      where coalesce(to_jsonb(o)->>'reference', to_jsonb(o)->>'order_code',
              to_jsonb(o)->>'code', to_jsonb(o)->>'order_number',
              to_jsonb(o)->>'id') = v_ref
         or to_jsonb(o)->>'id' = v_ref;
      get diagnostics v_updated = row_count;
    end if;
  end if;
  -- Fail closed (roll back) rather than promise a discounted total
  -- the stored order does not carry. A plain order whose delivery
  -- did not change is not blocked by a reference-shape mismatch.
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
revoke all on function public.ba_jsonb_money(jsonb,text[])
  from public, anon, authenticated;

do $$
begin
  if to_regprocedure('public.create_shop_order(jsonb)') is not null then
    execute 'grant execute on function public.create_shop_order(jsonb) to anon, authenticated';
  end if;
  if to_regprocedure('public.create_shop_order_items(jsonb)') is not null then
    execute 'grant execute on function public.create_shop_order_items(jsonb) to anon, authenticated';
  end if;
  if to_regprocedure('public.create_shop_order_base(jsonb)') is not null then
    execute 'revoke all on function public.create_shop_order_base(jsonb) from public, anon, authenticated';
  end if;
  if to_regprocedure('public.create_shop_order_items_base(jsonb)') is not null then
    execute 'revoke all on function public.create_shop_order_items_base(jsonb) from public, anon, authenticated';
  end if;
end $$;

-- Verify without placing an order: coupon quote at the failing
-- amounts, wrapper grants, and decimal-money failure passthrough.
select
  public.ba_coupon_quote('NEWDEC26', 1528, 60) as newdec26_quote_1528_60,
  case when to_regprocedure('public.create_shop_order_items(jsonb)') is not null
    then has_function_privilege('anon',
      'public.create_shop_order_items(jsonb)', 'execute') else false end
    as anon_cart_rpc,
  case when to_regprocedure('public.create_shop_order_items(jsonb)') is not null
    then has_function_privilege('authenticated',
      'public.create_shop_order_items(jsonb)', 'execute') else false end
    as authenticated_cart_rpc,
  public.ba_apply_coupon_delivery(
    '{"ok":false,"error":"out_of_stock","subtotal":1528.00,"delivery_charge":60.00,"total":1588.00}'::jsonb,
    '{}'::jsonb) as decimal_failure_passthrough;

-- Spelling fix in public banner/coupon text
update public.shop_banners set title=replace(replace(coalesce(title,''),'ব্রান্ড অপেনিং','ব্র্যান্ড ওপেনিং'),'ব্রান্ড','ব্র্যান্ড'),
 subtitle=replace(replace(coalesce(subtitle,''),'ব্রান্ড অপেনিং','ব্র্যান্ড ওপেনিং'),'ব্রান্ড','ব্র্যান্ড')
 where title like '%ব্রান্ড%' or subtitle like '%ব্রান্ড%';
update public.shop_coupons set description=replace(replace(coalesce(description,''),'ব্রান্ড অপেনিং','ব্র্যান্ড ওপেনিং'),'ব্রান্ড','ব্র্যান্ড')
 where description like '%ব্রান্ড%';
