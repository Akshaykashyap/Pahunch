-- PAHUNCH update 002 — order workflow: customer sees the assigned rider's name & phone.
-- Run once in Supabase → SQL Editor if you installed before this update. Safe to run again.

-- Order workflow: show the assigned rider's name/phone to the customer (filled automatically when admin assigns a rider)
alter table public.orders add column if not exists rider_name  text;
alter table public.orders add column if not exists rider_phone text;
create or replace function public.set_rider_info() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.rider_id is distinct from old.rider_id then
    if new.rider_id is null then new.rider_name := null; new.rider_phone := null;
    else select full_name, phone into new.rider_name, new.rider_phone from public.profiles where id = new.rider_id; end if;
  end if;
  return new;
end $$;
drop trigger if exists orders_rider_info on public.orders;
create trigger orders_rider_info before update on public.orders for each row execute function public.set_rider_info();

-- keep non-admins from editing rider info directly
create or replace function public.guard_order_update() returns trigger language plpgsql as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if new.subtotal <> old.subtotal or new.total <> old.total or new.delivery_fee <> old.delivery_fee
       or new.payment_status <> old.payment_status or new.razorpay_order_id is distinct from old.razorpay_order_id
       or new.razorpay_payment_id is distinct from old.razorpay_payment_id or new.customer_id <> old.customer_id
       or new.shop_id <> old.shop_id then
      raise exception 'Not allowed to change payment or price details.';
    end if;
    if new.rider_id is distinct from old.rider_id then raise exception 'Only admin can assign riders.'; end if;
    if new.rider_name is distinct from old.rider_name or new.rider_phone is distinct from old.rider_phone then raise exception 'Only admin can assign riders.'; end if;
  end if;
  return new;
end $$;

create or replace function public.pahunch_health() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'schema', 3,
    'leads', to_regclass('public.leads') is not null,
    'profile_address', exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'address'),
    'rider_info', exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'orders' and column_name = 'rider_name'),
    'place_order', exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'place_order'),
    'active_shops', (select count(*) from public.shops where is_active))
$$;
grant execute on function public.pahunch_health() to anon, authenticated;
notify pgrst, 'reload schema';
