-- Deleting an undelivered order that still holds stock gives the stock back.
-- Stops without changes if another delete trigger already exists, to avoid
-- restoring twice. Delete the order row only; do not delete its items first.
-- Rollback: drop trigger orders_restore_stock on public.orders;
--           drop function public.restore_stock_on_order_delete();
do $$ begin
  if exists (select 1 from pg_trigger where not tgisinternal and (tgtype & 8) = 8
             and tgrelid in ('public.orders'::regclass, 'public.order_items'::regclass)
             and tgname <> 'orders_restore_stock') then
    raise exception 'another delete trigger exists on orders/order_items: check it first';
  end if;
end $$;
create or replace function public.restore_stock_on_order_delete()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(old.stock_reserved, false) and old.order_status is distinct from 'delivered' then
    update public.books b set stock = b.stock + i.qty
      from (select book_id, sum(quantity) as qty from public.order_items
             where order_id = old.id group by book_id) i
     where b.id = i.book_id;
  end if;
  return old;
end $$;
drop trigger if exists orders_restore_stock on public.orders;
create trigger orders_restore_stock before delete on public.orders
  for each row execute function public.restore_stock_on_order_delete();
