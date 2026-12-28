-- Fix (28 Dec 2026 audit): live ba_order_lookup still references
-- orders.order_number, which does not exist (live probe: HTTP 400
-- column "order_number" does not exist), so guest order lookup fails.
-- Re-apply the to_jsonb-based version from 20261227_07, which reads
-- order_code/reference/code without assuming the column exists.
-- Idempotent: safe to run whether or not 07 was applied before.
-- Rollback: drop function public.ba_order_lookup(text, text);

-- alter table public.orders drop column if exists courier_name,
--             drop column if exists tracking_id;

alter table public.orders add column if not exists courier_name text;
alter table public.orders add column if not exists tracking_id text;
alter table public.orders add column if not exists courier_status text;
alter table public.orders add column if not exists courier_location text;
alter table public.orders add column if not exists courier_updated_at timestamptz;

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
