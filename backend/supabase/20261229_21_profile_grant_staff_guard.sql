-- 1. PostgREST upsert also sets the key column on conflict, so it needs
--    UPDATE(id). RLS (id = auth.uid()) still blocks changing it.
grant update (id) on public.profiles to authenticated;

-- 2. Staff guard: also cover list_price and discount_percent.
create or replace function public.ba_guard_book_staff_update() returns trigger
language plpgsql set search_path=public as $$
declare r text := public.ba_current_role(); k text;
begin
  foreach k in array array['price','discount_price','list_price','discount_percent'] loop
    if r in ('inventory','salesman') and (to_jsonb(new)->>k) is distinct from (to_jsonb(old)->>k) then
      raise exception 'staff role cannot change price';
    end if;
  end loop;
  if r = 'salesman' and (new.stock is distinct from old.stock or new.status is distinct from old.status
      or new.title is distinct from old.title) then
    raise exception 'salesman can only update cover';
  end if;
  return new;
end $$;
