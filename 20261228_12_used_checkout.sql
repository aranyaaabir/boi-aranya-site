-- Used checkout fix 2026-12-28.
-- Simplified model: each used copy is its own public.books row
-- (copy_type='used', own slug/price/stock), no broker/used_copies row.
-- Base RPCs reject option_type/copy_type='used' without used_copy_id.
-- Normalize only that case to the base RPC's atomic books-row reserve;
-- a real used_copy_id is passed through unchanged. Cancel already
-- restores books.stock by order_items.book_id exactly once
-- (admin_cancel_order + stock_reserved guard).
-- Idempotent: replaces only the coupon wrappers from migration 10.

create or replace function public.ba_normalize_used_payload(p_payload jsonb)
returns jsonb language plpgsql immutable set search_path = public as $$
declare
  v jsonb := coalesce(p_payload, '{}'::jsonb);
  v_items jsonb;
begin
  if coalesce(v->>'option_type', v->>'copy_type') = 'used'
     and nullif(trim(coalesce(v->>'used_copy_id','')), '') is null then
    v := v || jsonb_build_object(
      'option_type', 'new', 'copy_type', 'new',
      'book_copy_type', 'used', 'used_copy_id', null);
  end if;
  if jsonb_typeof(v->'items') = 'array' then
    select coalesce(jsonb_agg(
      case when coalesce(it->>'copy_type', it->>'option_type') = 'used'
            and nullif(trim(coalesce(it->>'used_copy_id','')), '') is null
           then it || jsonb_build_object(
             'copy_type', 'new', 'option_type', 'new',
             'book_copy_type', 'used', 'used_copy_id', null)
           else it end
      order by ord), '[]'::jsonb)
      into v_items
      from jsonb_array_elements(v->'items') with ordinality as t(it, ord);
    v := jsonb_set(v, '{items}', v_items);
  end if;
  return v;
end $$;

-- After a successful reserve, mark items whose books row is used, when
-- order_items.copy_type exists. Same transaction as the order.
create or replace function public.ba_mark_used_order_items(p_result jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_ref text := coalesce(p_result->>'reference', p_result->>'order_code',
    p_result->>'order_reference');
begin
  if coalesce((p_result->>'ok')::boolean, false) is not true
     or p_result->>'message_key' = 'order_exists' or v_ref is null then
    return p_result;
  end if;
  if exists (select 1 from information_schema.columns
             where table_schema='public' and table_name='order_items'
               and column_name='copy_type') then
    execute $q$
      update public.order_items i set copy_type = 'used'
        from public.orders o, public.books b
       where i.order_id = o.id and i.book_id = b.id
         and o.reference = $1 and b.copy_type = 'used'
    $q$ using v_ref;
  end if;
  return p_result;
end $$;

create or replace function public.create_shop_order(payload jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  return public.ba_mark_used_order_items(public.ba_apply_coupon_delivery(
    public.create_shop_order_base(public.ba_normalize_used_payload(payload)),
    payload));
end $$;

do $$
begin
  if to_regprocedure('public.create_shop_order_items_base(jsonb)') is not null then
    execute $f$
      create or replace function public.create_shop_order_items(payload jsonb)
      returns jsonb language plpgsql security definer set search_path = public as $b$
      begin
        return public.ba_mark_used_order_items(public.ba_apply_coupon_delivery(
          public.create_shop_order_items_base(
            public.ba_normalize_used_payload(payload)), payload));
      end $b$;
    $f$;
  end if;
end $$;

revoke all on function public.ba_normalize_used_payload(jsonb)
  from public, anon, authenticated;
revoke all on function public.ba_mark_used_order_items(jsonb)
  from public, anon, authenticated;
grant execute on function public.create_shop_order(jsonb) to anon, authenticated;
do $$
begin
  if to_regprocedure('public.create_shop_order_items(jsonb)') is not null then
    execute 'grant execute on function public.create_shop_order_items(jsonb) to anon, authenticated';
  end if;
end $$;

-- Verify without placing an order: normalization only.
select
  public.ba_normalize_used_payload(
    '{"option_type":"used","used_copy_id":null}'::jsonb) as single_used,
  public.ba_normalize_used_payload(
    '{"items":[{"slug":"x","copy_type":"used","quantity":1}]}'::jsonb) as cart_used;
