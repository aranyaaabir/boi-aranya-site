-- Paid ebook R2 shift 2026-12-29. Run once in Supabase SQL editor.
-- Files move to Cloudflare R2 private bucket paid-ebooks (free 10 GB);
-- Supabase keeps books/orders/profiles only. This RPC is how the
-- Pages Function (/api/ebook) checks a buyer: own account email,
-- payment verified, order not cancelled, item is the volume itself
-- or the ebook_bundle of its series. Safe to re-run.

create or replace function public.ba_ebook_entitled(p_slug text)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_email text;
begin
  if auth.uid() is null or p_slug is null or p_slug = '' then
    return false;
  end if;
  select lower(email) into v_email from auth.users where id = auth.uid();
  if v_email is null or v_email = '' then
    return false;
  end if;
  return exists (
    select 1
    from public.orders o
    join public.order_items i
      on to_jsonb(i)->>'order_id' = to_jsonb(o)->>'id'
    join public.books bought
      on bought.id::text = coalesce(to_jsonb(i)->>'book_id', '')
      or bought.slug = coalesce(to_jsonb(i)->>'slug',
                                to_jsonb(i)->>'book_slug', '')
    join public.books vol on vol.slug = p_slug and vol.format = 'ebook'
    where lower(coalesce(to_jsonb(o)->>'customer_email',
                         to_jsonb(o)->>'email', '')) = v_email
      and lower(coalesce(to_jsonb(o)->>'payment_status', '')) in
          ('verified','paid','completed','done')
      and coalesce(to_jsonb(o)->>'order_status',
                   to_jsonb(o)->>'status', '') <> 'cancelled'
      and (bought.slug = vol.slug
           or (bought.format = 'ebook_bundle'
               and bought.series_slug is not null
               and bought.series_slug = vol.series_slug))
  );
end;
$$;

revoke all on function public.ba_ebook_entitled(text) from public, anon;
grant execute on function public.ba_ebook_entitled(text) to authenticated;

-- Old Supabase Storage path is dead (403 permission denied for table
-- users on upload). Drop its policies; delete the paid-ebooks and
-- covers/preview storage objects later from the dashboard once the
-- R2 test upload + buyer download pass. No book/order data touched.
drop policy if exists paid_ebooks_admin_all on storage.objects;
drop policy if exists paid_ebooks_buyer_read on storage.objects;

-- Verify (no order placed):
select
  has_function_privilege('authenticated',
    'public.ba_ebook_entitled(text)', 'execute') as entitled_rpc,
  has_function_privilege('anon',
    'public.ba_ebook_entitled(text)', 'execute') as anon_entitled_rpc;
