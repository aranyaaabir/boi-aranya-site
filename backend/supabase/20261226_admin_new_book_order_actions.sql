-- Admin: add new book + order actions (confirm/cancel/payment verified/delivered).
-- Run once in Supabase SQL editor. Safe to re-run.

-- New book insert / delete (admin only)
drop policy if exists books_admin_insert on public.books;
create policy books_admin_insert on public.books
  for insert to authenticated
  with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));

drop policy if exists books_admin_delete on public.books;
create policy books_admin_delete on public.books
  for delete to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));

-- Order actions update (admin only; confirm/payment verified/delivered are plain PATCHes)
drop policy if exists orders_admin_update on public.orders;
create policy orders_admin_update on public.orders
  for update to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'))
  with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));

-- Cancel an order atomically and restore reserved stock exactly once.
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
  if coalesce(o.stock_reserved, false) then
    update public.books b
       set stock = b.stock + i.quantity
      from public.order_items i
     where i.order_id = o.id and i.book_id = b.id;
  end if;
  update public.orders
     set order_status = 'cancelled', stock_reserved = false, updated_at = now()
   where id = o.id
   returning * into o;
  return o;
end;
$$;

grant execute on function public.admin_cancel_order(uuid) to authenticated;
