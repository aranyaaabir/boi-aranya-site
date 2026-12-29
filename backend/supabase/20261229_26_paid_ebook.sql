-- Paid ebook system 2026-12-29. Run once in Supabase SQL editor.
-- Safe to re-run. No data deleted.
-- Model: public.books row per volume (format='ebook') and one row
-- for the full series/group (format='ebook_bundle', group price +
-- discount like hardcopy). Volumes share series_slug.
-- Full PDF: private bucket paid-ebooks/full/<slug>.pdf
-- Preview first 7 pages: public covers/preview/<slug>.pdf
-- Buyer download: signed-in + payment verified order containing the
-- volume, or the bundle of its series. Storage policy enforces it.

alter table public.books add column if not exists format text not null default 'print';
alter table public.books add column if not exists series_slug text;
alter table public.books add column if not exists series_title text;
alter table public.books add column if not exists volume_no integer;
alter table public.books add column if not exists ebook_path text;
alter table public.books add column if not exists preview_path text;
alter table public.books add column if not exists preview_pages integer not null default 7;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'books_format_check') then
    alter table public.books add constraint books_format_check
      check (format in ('print','ebook','ebook_bundle'));
  end if;
end $$;

create index if not exists books_series_idx on public.books(series_slug, volume_no);

-- Private bucket for full paid PDFs.
insert into storage.buckets (id, name, public)
values ('paid-ebooks', 'paid-ebooks', false)
on conflict (id) do update set public = false;

-- Admin/staff manage paid ebook files.
drop policy if exists paid_ebooks_admin_all on storage.objects;
create policy paid_ebooks_admin_all on storage.objects
  for all to authenticated
  using (bucket_id = 'paid-ebooks' and exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role in ('admin','salesman')))
  with check (bucket_id = 'paid-ebooks' and exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role in ('admin','salesman')));

-- Buyer read: own verified-paid order contains this volume
-- (full/<slug>.pdf) or the bundle row of the same series.
-- Order email must match the signed-in account email.
drop policy if exists paid_ebooks_buyer_read on storage.objects;
create policy paid_ebooks_buyer_read on storage.objects
  for select to authenticated
  using (
    bucket_id = 'paid-ebooks'
    and name like 'full/%.pdf'
    and exists (
      select 1
      from public.orders o
      join public.order_items i
        on to_jsonb(i)->>'order_id' = to_jsonb(o)->>'id'
      join public.books bought
        on bought.id::text = coalesce(to_jsonb(i)->>'book_id', '')
        or bought.slug = coalesce(to_jsonb(i)->>'slug', to_jsonb(i)->>'book_slug', '')
      join public.books vol
        on vol.slug = regexp_replace(split_part(storage.objects.name, '/', 2), '\.pdf$', '')
      where lower(coalesce(to_jsonb(o)->>'customer_email', to_jsonb(o)->>'email', '')) =
            lower(coalesce((select email from auth.users where id = auth.uid()), ''))
        and lower(coalesce(to_jsonb(o)->>'payment_status', '')) in
            ('verified','paid','completed','done')
        and coalesce(to_jsonb(o)->>'order_status', to_jsonb(o)->>'status', '') <> 'cancelled'
        and (
          bought.slug = vol.slug
          or (bought.format = 'ebook_bundle'
              and bought.series_slug is not null
              and bought.series_slug = vol.series_slug)
        )
    )
  );

-- Ebook-only orders: no delivery charge. Patch the existing
-- coupon/delivery wrapper: when every payload item slug is an
-- ebook/bundle, delivery becomes 0 (total adjusted + stored).
-- Replaces ba_apply_coupon_delivery with the 20261228_16 body plus
-- the ebook check. If that function does not exist, skip.
do $$ begin
  if to_regprocedure('public.ba_apply_coupon_delivery(jsonb,jsonb)') is null then
    raise notice 'ba_apply_coupon_delivery missing, ebook delivery patch skipped';
  end if;
end $$;

create or replace function public.ba_is_ebook_order(p_payload jsonb)
returns boolean language plpgsql stable security definer
set search_path = public as $$
declare v_slugs text[]; v_count int; v_ebook int;
begin
  select array_agg(s) into v_slugs from (
    select coalesce(x->>'slug', x->>'book_slug') as s
    from jsonb_array_elements(coalesce(p_payload->'items', '[]'::jsonb)) x
    union all
    select coalesce(p_payload->>'slug', p_payload->>'book_slug')
  ) t where s is not null and s <> '';
  if v_slugs is null or array_length(v_slugs, 1) is null then
    return false;
  end if;
  select count(*), count(*) filter (where format in ('ebook','ebook_bundle'))
    into v_count, v_ebook
  from public.books where slug = any(v_slugs);
  return v_count = array_length(v_slugs, 1) and v_ebook = v_count and v_count > 0;
end $$;
revoke all on function public.ba_is_ebook_order(jsonb) from public, anon, authenticated;

-- Wrap delivery adjustment by renaming current wrapper once.
do $$ begin
  if to_regprocedure('public.ba_apply_coupon_delivery(jsonb,jsonb)') is not null
     and to_regprocedure('public.ba_apply_coupon_delivery_pre_ebook(jsonb,jsonb)') is null then
    alter function public.ba_apply_coupon_delivery(jsonb, jsonb)
      rename to ba_apply_coupon_delivery_pre_ebook;
    revoke all on function public.ba_apply_coupon_delivery_pre_ebook(jsonb,jsonb)
      from public, anon, authenticated;
  end if;
end $$;

create or replace function public.ba_apply_coupon_delivery(
  p_result jsonb, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_result jsonb; v_ref text; v_delivery int; v_total int;
begin
  if to_regprocedure('public.ba_apply_coupon_delivery_pre_ebook(jsonb,jsonb)') is not null then
    v_result := public.ba_apply_coupon_delivery_pre_ebook(p_result, p_payload);
  else
    v_result := p_result;
  end if;
  if coalesce((v_result->>'ok')::boolean, false) is not true
     or v_result->>'message_key' = 'order_exists'
     or not public.ba_is_ebook_order(p_payload) then
    return v_result;
  end if;
  v_delivery := coalesce(public.ba_jsonb_money(v_result, 'delivery_charge','delivery'), 0);
  v_total := public.ba_jsonb_money(v_result, 'total','total_amount','grand_total');
  if v_delivery = 0 or v_total is null then
    return v_result || jsonb_build_object('delivery_charge', 0);
  end if;
  v_ref := coalesce(nullif(v_result->>'reference',''),
    nullif(v_result->>'order_code',''), nullif(v_result->>'order_reference',''),
    nullif(v_result->>'code',''), nullif(v_result->>'order_number',''),
    nullif(v_result->>'id',''));
  v_total := greatest(0, v_total - v_delivery);
  if v_ref is not null then
    update public.orders o set delivery_charge = 0, total = v_total
    where coalesce(to_jsonb(o)->>'reference', to_jsonb(o)->>'order_code',
            to_jsonb(o)->>'code', to_jsonb(o)->>'order_number',
            to_jsonb(o)->>'id') = v_ref
       or to_jsonb(o)->>'id' = v_ref;
  end if;
  return v_result || jsonb_build_object('delivery_charge', 0, 'total', v_total);
end $$;
revoke all on function public.ba_apply_coupon_delivery(jsonb,jsonb)
  from public, anon, authenticated;

-- Verify (no order placed):
select
  exists (select 1 from information_schema.columns
    where table_schema='public' and table_name='books' and column_name='format')
    as books_format_column,
  exists (select 1 from storage.buckets where id='paid-ebooks' and public=false)
    as paid_ebooks_private_bucket,
  public.ba_is_ebook_order('{"items":[{"slug":"__none__"}]}'::jsonb)
    as ebook_order_check_false;
