-- Delivery charge always applies once a zone is selected.
-- Free-over-threshold was never confirmed; a threshold left in settings
-- silently dropped the charge while the UI said it was added.
update public.shop_settings set value='0'::jsonb
where key='free_delivery_threshold';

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
  v_inside int; v_outside int; v_new_delivery int;
  v_coupon jsonb; v_discount int := 0; v_code text;
begin
  if coalesce((p_result->>'ok')::boolean, false) is not true
     or p_result->>'message_key' = 'order_exists' then
    return p_result;
  end if;
  select coalesce((select (value)::int from shop_settings
    where key='delivery_inside'),60),
    coalesce((select (value)::int from shop_settings
    where key='delivery_outside'),120)
    into v_inside, v_outside;
  v_new_delivery := case when v_area like '%outside%' then v_outside
    else v_inside end;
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

revoke all on function public.ba_apply_coupon_delivery(jsonb,jsonb) from public, anon, authenticated;
select 'delivery_always_charged' as result,
  (select value from public.shop_settings where key='free_delivery_threshold') as free_delivery_threshold;
