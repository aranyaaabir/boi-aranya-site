-- A delivered order can no longer be cancelled (it would return sold stock).
-- Rollback: re-run the admin_cancel_order block of
-- 20261226_admin_new_book_order_actions.sql.
create or replace function public.admin_cancel_order(p_order_id uuid)
returns public.orders
language plpgsql
security definer
set search_path = public
as $$
declare
  o public.orders;
begin
  if not exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin') then
    raise exception 'admin only';
  end if;
  select * into o from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'order not found';
  end if;
  if o.order_status = 'cancelled' then
    return o;
  end if;
  if o.order_status = 'delivered' then
    raise exception 'delivered order cannot be cancelled';
  end if;
  if coalesce(o.stock_reserved, false) then
    update public.books b
       set stock = b.stock + i.quantity
      from (select book_id, sum(quantity) as quantity from public.order_items
             where order_id = o.id group by book_id) i
     where i.book_id = b.id;
  end if;
  update public.orders
     set order_status = 'cancelled', stock_reserved = false, updated_at = now()
   where id = o.id
   returning * into o;
  return o;
end;
$$;

revoke all on function public.admin_cancel_order(uuid) from public, anon;
grant execute on function public.admin_cancel_order(uuid) to authenticated;
