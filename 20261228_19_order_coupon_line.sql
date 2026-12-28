-- Order coupon line fix 2026-12-28 (full scan bug 5).
-- Symptom: an order with a coupon (for example -183) showed
-- subtotal, delivery and total with no coupon line, so the
-- figures did not visibly add up in My Orders / order lookup.
-- Cause: ba_order_lookup returned no coupon fields at all, and
-- ba_my_orders returned coupon_discount but no coupon_code; the
-- frontend also never rendered the line.
-- This file is additive only: same functions, same existing
-- fields, plus coupon_code (both) and coupon_discount (lookup).
-- The frontend renders the line only when coupon_discount > 0
-- and works unchanged before this file is run.
-- Idempotent. Rollback: re-run 20261228_14 and 20261228_18.

alter table public.orders add column if not exists coupon_code text;
alter table public.orders add column if not exists coupon_discount integer not null default 0;

create or replace function public.ba_my_orders()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_email text;
  v_rows jsonb;
begin
  if auth.uid() is null then
    return '[]'::jsonb;
  end if;
  select lower(email) into v_email from auth.users where id = auth.uid();
  if v_email is null or v_email = '' then
    return '[]'::jsonb;
  end if;

  select coalesce(jsonb_agg(x.obj order by x.created_at desc), '[]'::jsonb)
    into v_rows
  from (
    select
      to_jsonb(o)->>'created_at' as created_at,
      jsonb_build_object(
        'id', to_jsonb(o)->>'id',
        'order_code', coalesce(to_jsonb(o)->>'order_number',
                               to_jsonb(o)->>'order_code',
                               to_jsonb(o)->>'reference',
                               to_jsonb(o)->>'code'),
        'reference', coalesce(to_jsonb(o)->>'reference',
                              to_jsonb(o)->>'order_code',
                              to_jsonb(o)->>'code'),
        'order_status', coalesce(to_jsonb(o)->>'order_status',
                                 to_jsonb(o)->>'status', 'pending'),
        'payment_status', coalesce(to_jsonb(o)->>'payment_status', 'unpaid'),
        'payment_method', coalesce(to_jsonb(o)->>'payment_method', ''),
        'subtotal', coalesce((to_jsonb(o)->>'subtotal')::numeric, 0),
        'delivery_charge', coalesce((to_jsonb(o)->>'delivery_charge')::numeric, 0),
        'coupon_code', coalesce(to_jsonb(o)->>'coupon_code', ''),
        'coupon_discount', coalesce((to_jsonb(o)->>'coupon_discount')::numeric, 0),
        'total', coalesce((to_jsonb(o)->>'total_amount')::numeric,
                          (to_jsonb(o)->>'total')::numeric,
                          (to_jsonb(o)->>'grand_total')::numeric, 0),
        'created_at', to_jsonb(o)->>'created_at'
      ) as obj
    from public.orders o
    where lower(coalesce(to_jsonb(o)->>'customer_email',
                         to_jsonb(o)->>'email', '')) = v_email
       or coalesce(to_jsonb(o)->>'user_id', '') = auth.uid()::text
    order by to_jsonb(o)->>'created_at' desc
    limit 30
  ) x;

  return coalesce(v_rows, '[]'::jsonb);
end;
$$;

revoke all on function public.ba_my_orders() from public, anon;
grant execute on function public.ba_my_orders() to authenticated;

create or replace function public.ba_order_lookup(
  p_order_number text,
  p_phone text
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_number text := upper(regexp_replace(
    translate(coalesce(p_order_number, ''), '০১২৩৪৫৬৭৮৯', '0123456789'),
    '[\s#]', '', 'g'));
  v_phone text := regexp_replace(
    translate(coalesce(p_phone, ''), '০১২৩৪৫৬৭৮৯', '0123456789'),
    '\D', '', 'g');
  v_order jsonb;
  v_items jsonb;
begin
  -- Normalize +8801XXXXXXXXX / 8801XXXXXXXXX to 01XXXXXXXXX.
  if v_phone like '880%' and length(v_phone) = 13 then
    v_phone := '0' || substr(v_phone, 4);
  end if;
  if v_number = '' or v_phone !~ '^01[3-9][0-9]{8}$' then
    return null;
  end if;

  select to_jsonb(o) into v_order
    from public.orders o
   where upper(regexp_replace(coalesce(
           to_jsonb(o)->>'order_number',
           to_jsonb(o)->>'order_code',
           to_jsonb(o)->>'reference',
           to_jsonb(o)->>'code', ''), '[\s#]', '', 'g')) = v_number
     and (case
            when regexp_replace(coalesce(
                   to_jsonb(o)->>'customer_phone',
                   to_jsonb(o)->>'phone', ''), '\D', '', 'g') like '880%'
                 and length(regexp_replace(coalesce(
                   to_jsonb(o)->>'customer_phone',
                   to_jsonb(o)->>'phone', ''), '\D', '', 'g')) = 13
            then '0' || substr(regexp_replace(coalesce(
                   to_jsonb(o)->>'customer_phone',
                   to_jsonb(o)->>'phone', ''), '\D', '', 'g'), 4)
            else regexp_replace(coalesce(
                   to_jsonb(o)->>'customer_phone',
                   to_jsonb(o)->>'phone', ''), '\D', '', 'g')
          end) = v_phone
   limit 1;

  if v_order is null then
    return null;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
           'title', coalesce(to_jsonb(i)->>'book_title', to_jsonb(i)->>'title_snapshot',
                             to_jsonb(i)->>'title', 'বই'),
           'author', coalesce(to_jsonb(i)->>'book_author',
                              to_jsonb(i)->>'author', ''),
           'quantity', coalesce((to_jsonb(i)->>'quantity')::numeric, 1),
           'unit_price', coalesce((to_jsonb(i)->>'unit_price')::numeric, 0),
           'total_price', coalesce((to_jsonb(i)->>'total_price')::numeric,
             coalesce((to_jsonb(i)->>'unit_price')::numeric, 0) *
             coalesce((to_jsonb(i)->>'quantity')::numeric, 1))
         ) order by to_jsonb(i)->>'created_at'), '[]'::jsonb)
    into v_items
    from public.order_items i
   where to_jsonb(i)->>'order_id' = v_order->>'id';

  return jsonb_build_object(
    'order_number', coalesce(v_order->>'order_number',
                             v_order->>'order_code',
                             v_order->>'reference',
                             v_order->>'code'),
    'status', coalesce(v_order->>'order_status', v_order->>'status', 'pending'),
    'payment_status', coalesce(v_order->>'payment_status', 'unpaid'),
    'payment_method', coalesce(v_order->>'payment_method', ''),
    'items', v_items,
    'subtotal', coalesce((v_order->>'subtotal')::numeric, 0),
    'delivery_charge', coalesce((v_order->>'delivery_charge')::numeric, 0),
    'coupon_code', coalesce(v_order->>'coupon_code', ''),
    'coupon_discount', coalesce((v_order->>'coupon_discount')::numeric, 0),
    'total', coalesce((v_order->>'total_amount')::numeric,
                      (v_order->>'total')::numeric,
                      (v_order->>'grand_total')::numeric, 0),
    -- Area only: thana/district/division or zone. No street address.
    'delivery_area', nullif(trim(concat_ws(', ',
      nullif(v_order->>'thana', ''),
      nullif(v_order->>'district', ''),
      nullif(v_order->>'division', ''))), ''),
    'delivery_zone', coalesce(v_order->>'delivery_zone', v_order->>'area', ''),
    'courier_name', coalesce(v_order->>'courier_name', ''),
    'tracking_id', coalesce(v_order->>'tracking_id',
                            v_order->>'courier_tracking_id', ''),
    'courier_status', coalesce(v_order->>'courier_status', ''),
    'courier_location', coalesce(v_order->>'courier_location', ''),
    'courier_updated_at', v_order->>'courier_updated_at',
    'created_at', v_order->>'created_at'
  );
end;
$$;

revoke all on function public.ba_order_lookup(text, text) from public;
grant execute on function public.ba_order_lookup(text, text)
  to anon, authenticated;
