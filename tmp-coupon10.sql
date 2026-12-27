-- Coupon + delivery settings wrapper. Run AFTER 09 sections migration.
-- Renames live create_shop_order[_items] to *_base once, then wraps them.
-- Same transaction: invalid coupon raises, rolling back order+stock.
-- Idempotent: second run detects *_base and only replaces wrappers.
do $$
begin
  if to_regprocedure('public.create_shop_order(jsonb)') is not null
     and to_regprocedure('public.create_shop_order_base(jsonb)') is null then
    alter function public.create_shop_order(jsonb)
      rename to create_shop_order_base;
  end if;
  if to_regprocedure('public.create_shop_order_items(jsonb)') is not null
     and to_regprocedure('public.create_shop_order_items_base(jsonb)') is null then
    alter function public.create_shop_order_items(jsonb)
      rename to create_shop_order_items_base;
  end if;
end $$;

create or replace function public.ba_apply_coupon_delivery(
  p_result jsonb, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_ref text := coalesce(p_result->>'reference', p_result->>'order_code',
    p_result->>'order_reference');
  v_subtotal int := coalesce((p_result->>'subtotal')::int, 0);
  v_delivery int := coalesce((p_result->>'delivery_charge')::int, 0);
  v_total int := coalesce((p_result->>'total')::int, v_subtotal + v_delivery);
  v_area text := coalesce(p_payload->>'area', p_payload->>'delivery_zone','');
  v_inside int; v_outside int; v_free int; v_new_delivery int;
  v_coupon jsonb; v_discount int := 0; v_code text;
begin
  if coalesce((p_result->>'ok')::boolean, false) is not true
     or p_result->>'message_key' = 'order_exists' then
    return p_result;
  end if;
  select coalesce((select (value)::int from shop_settings
    where key='delivery_inside'),60),
    coalesce((select (value)::int from shop_settings
    where key='delivery_outside'),120),
    coalesce((select (value)::int from shop_settings
    where key='free_delivery_threshold'),0)
    into v_inside, v_outside, v_free;
  v_new_delivery := case when v_area like '%outside%' then v_outside
    else v_inside end;
  if v_free > 0 and v_subtotal >= v_free then v_new_delivery := 0; end if;
  v_total := v_total - v_delivery + v_new_delivery;
  v_delivery := v_new_delivery;
  v_code := nullif(upper(trim(coalesce(p_payload->>'coupon_code',''))),'');
  if v_code is not null then
    v_coupon := public.ba_coupon_redeem(v_code, v_subtotal, v_delivery,
      coalesce(p_payload->>'phone',''),
      coalesce(v_ref, p_payload->>'idempotency_key',''));
    if coalesce((v_coupon->>'ok')::boolean,false) is not true then
      raise exception 'coupon_rejected:%', coalesce(v_coupon->>'error','coupon_invalid');
    end if;
    v_discount := coalesce((v_coupon->>'discount')::int,0);
    v_total := greatest(0, v_total - v_discount);
  end if;
  if v_ref is not null then
    update public.orders set delivery_charge = v_delivery, total = v_total,
      coupon_code = v_code, coupon_discount = v_discount
    where reference = v_ref;
  end if;
  return p_result || jsonb_build_object('delivery_charge', v_delivery,
    'coupon_code', v_code, 'coupon_discount', v_discount, 'total', v_total);
end $$;

create or replace function public.create_shop_order(payload jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  return public.ba_apply_coupon_delivery(
    public.create_shop_order_base(payload), payload);
end $$;

do $$
begin
  if to_regprocedure('public.create_shop_order_items_base(jsonb)') is not null then
    execute $f$
      create or replace function public.create_shop_order_items(payload jsonb)
      returns jsonb language plpgsql security definer set search_path = public as $b$
      begin
        return public.ba_apply_coupon_delivery(
          public.create_shop_order_items_base(payload), payload);
      end $b$;
    $f$;
  end if;
end $$;

revoke all on function public.ba_apply_coupon_delivery(jsonb,jsonb) from public, anon, authenticated;
revoke all on function public.create_shop_order_base(jsonb) from public, anon, authenticated;
grant execute on function public.create_shop_order(jsonb) to anon, authenticated;
-- After verifying a test coupon quote + admin settings, set Cloudflare env:
-- SHOP_COUPON_ENABLED=true and SHOP_SETTINGS_RPC_READY=true
