-- Signed-in My Orders fix 2026-12-28.
-- Symptom: order succeeds and guest lookup finds it, but signed-in
-- "আমার অর্ডার" showed "অর্ডার এখন দেখা যাচ্ছে না।"
-- Cause: shop.js selected directly from public.orders, whose RLS
-- only allows admin/salesman; a stale customer token also 401s.
-- This RPC returns only the caller's own orders (verified account
-- email match, or user_id when that column exists), sanitized to
-- the fields the drawer shows. No address/phone/payment reference.
-- Idempotent. Rollback: drop function public.ba_my_orders();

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

-- Verify shape without a customer session: anon must be denied,
-- authenticated grant must exist.
select
  has_function_privilege('authenticated', 'public.ba_my_orders()', 'execute')
    as authenticated_my_orders,
  has_function_privilege('anon', 'public.ba_my_orders()', 'execute')
    as anon_my_orders;
