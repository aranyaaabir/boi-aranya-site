-- Super admin itsmbillah@gmail.com manages staff roles.
alter table public.profiles add column if not exists is_super_admin boolean not null default false;
update public.profiles p set role='admin', is_super_admin=true from auth.users u where u.id=p.id and lower(u.email)='itsmbillah@gmail.com';
insert into public.profiles(id,role,is_super_admin) select id,'admin',true from auth.users where lower(email)='itsmbillah@gmail.com' on conflict(id) do update set role='admin',is_super_admin=true;

create or replace function public.ba_current_role() returns text language sql stable security definer set search_path=public as $$ select role from public.profiles where id=auth.uid() $$;
create or replace function public.ba_is_super_admin() returns boolean language sql stable security definer set search_path=public,auth as $$
 select exists(select 1 from public.profiles p join auth.users u on u.id=p.id where p.id=auth.uid() and (p.is_super_admin or lower(u.email)='itsmbillah@gmail.com')) $$;

create or replace function public.ba_list_staff() returns table(email text,role text,is_super_admin boolean)
language plpgsql security definer set search_path=public,auth as $$ begin
 if not public.ba_is_super_admin() then raise exception 'super admin only'; end if;
 return query select u.email::text,coalesce(p.role,'customer'),coalesce(p.is_super_admin,false)
 from auth.users u left join public.profiles p on p.id=u.id
 where coalesce(p.role,'customer')<>'customer' or coalesce(p.is_super_admin,false)
 order by coalesce(p.is_super_admin,false) desc,u.email;
end $$;

create or replace function public.ba_set_user_role(p_email text,p_role text) returns jsonb
language plpgsql security definer set search_path=public,auth as $$ declare v_id uuid; v_email text:=lower(trim(p_email)); begin
 if not public.ba_is_super_admin() then raise exception 'super admin only'; end if;
 if p_role not in ('admin','salesman','inventory','customer') then raise exception 'invalid role'; end if;
 if v_email='itsmbillah@gmail.com' then raise exception 'super admin role cannot be changed'; end if;
 select id into v_id from auth.users where lower(email)=v_email;
 if v_id is null then raise exception 'account not found: ask them to sign up first'; end if;
 insert into public.profiles(id,role,is_super_admin) values(v_id,p_role,false)
 on conflict(id) do update set role=excluded.role,is_super_admin=false;
 return jsonb_build_object('ok',true,'email',v_email,'role',p_role,'message','রোল সেভ হয়েছে।');
end $$;
revoke all on function public.ba_list_staff() from public,anon;
revoke all on function public.ba_set_user_role(text,text) from public,anon;
grant execute on function public.ba_list_staff() to authenticated;
grant execute on function public.ba_set_user_role(text,text) to authenticated;

-- Allow super-admin RPC to grant admin; everyone else still blocked.
create or replace function public.block_admin_escalation() returns trigger language plpgsql set search_path=public as $$ begin
 if current_user in ('anon','authenticated') and not public.ba_is_super_admin()
    and ((new.role='admin' and (tg_op='INSERT' or old.role is distinct from 'admin')) or new.is_super_admin) then
   raise exception 'admin role can only be granted by super admin'; end if;
 return new; end $$;

-- Staff access. Existing admin policies remain; these add salesman/inventory.
drop policy if exists books_inventory_all on public.books;
create policy books_inventory_all on public.books for all to authenticated
 using(public.ba_current_role()='inventory') with check(public.ba_current_role()='inventory');
drop policy if exists books_salesman_read_update on public.books;
create policy books_salesman_read on public.books for select to authenticated using(public.ba_current_role()='salesman');
drop policy if exists books_salesman_update on public.books;
create policy books_salesman_update on public.books for update to authenticated
 using(public.ba_current_role()='salesman') with check(public.ba_current_role()='salesman');
drop policy if exists orders_salesman_read on public.orders;
create policy orders_salesman_read on public.orders for select to authenticated using(public.ba_current_role()='salesman');
drop policy if exists orders_salesman_update on public.orders;
create policy orders_salesman_update on public.orders for update to authenticated
 using(public.ba_current_role()='salesman') with check(public.ba_current_role()='salesman');

-- Price/payment guards.
create or replace function public.ba_guard_book_staff_update() returns trigger language plpgsql set search_path=public as $$ begin
 if public.ba_current_role()='inventory' and (new.price is distinct from old.price or new.discount_price is distinct from old.discount_price) then
   raise exception 'inventory maintainer cannot change price'; end if;
 if public.ba_current_role()='salesman' and (new.price is distinct from old.price or new.discount_price is distinct from old.discount_price or new.stock is distinct from old.stock or new.status is distinct from old.status or new.title is distinct from old.title) then
   raise exception 'salesman can only update cover'; end if;
 return new; end $$;
drop trigger if exists ba_guard_book_staff_update on public.books;
create trigger ba_guard_book_staff_update before update on public.books for each row execute function public.ba_guard_book_staff_update();

create or replace function public.ba_guard_order_payment() returns trigger language plpgsql set search_path=public as $$ begin
 if public.ba_current_role()='salesman' and (new.payment_status is distinct from old.payment_status or new.total is distinct from old.total) then
   raise exception 'salesman cannot verify payment or change total'; end if;
 return new; end $$;
drop trigger if exists ba_guard_order_payment on public.orders;
create trigger ba_guard_order_payment before update on public.orders for each row execute function public.ba_guard_order_payment();

select u.email,p.role,p.is_super_admin from public.profiles p join auth.users u on u.id=p.id where p.is_super_admin or p.role<>'customer' order by p.is_super_admin desc,u.email;
