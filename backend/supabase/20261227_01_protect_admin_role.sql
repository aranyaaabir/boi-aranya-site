-- Signed-in or anonymous API users can never make themselves (or anyone) admin.
-- Owners still set roles from the SQL editor.
-- Rollback: drop trigger profiles_block_admin_escalation on public.profiles;
--           drop function public.block_admin_escalation();
create or replace function public.block_admin_escalation()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user in ('anon', 'authenticated') and new.role = 'admin'
     and (tg_op = 'INSERT' or old.role is distinct from 'admin') then
    raise exception 'admin role can only be granted by the owner';
  end if;
  return new;
end $$;
drop trigger if exists profiles_block_admin_escalation on public.profiles;
create trigger profiles_block_admin_escalation before insert or update on public.profiles
  for each row execute function public.block_admin_escalation();
