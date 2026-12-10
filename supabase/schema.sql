-- PAHUNCH — database schema for Supabase (PostgreSQL)
-- Run this whole file once in: Supabase dashboard → SQL Editor → New query → Run.
-- Then run seed.sql for sample shops (optional, replace with real shops later).

create extension if not exists pgcrypto;

-- ───────────────────────── Profiles & roles ─────────────────────────
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text,
  phone       text,
  role        text not null default 'customer' check (role in ('customer','shop_owner','rider','admin')),
  address     text,          -- default delivery address (pre-fills checkout)
  area        text,
  created_at  timestamptz not null default now()
);
alter table public.profiles add column if not exists address text;
alter table public.profiles add column if not exists area text;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, phone)
  values (new.id, new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'phone')
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- helper: current user's role (security definer avoids RLS recursion)
create or replace function public.current_role_name() returns text
language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid()
$$;
create or replace function public.is_admin() returns boolean
language sql stable as $$ select coalesce(public.current_role_name() = 'admin', false) $$;

-- ───────────────────────── Shops & items ─────────────────────────
create table if not exists public.shops (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid references public.profiles(id) on delete set null,
  category      text not null check (category in ('grocery','food','pharmacy')),
  name          text not null,
  tagline       text,
  description   text,
  address       text,
  area          text not null default 'Dharamshala',
  phone         text,
  image_url     text,
  opening_hours text default '9:00 AM – 9:00 PM',
  is_open       boolean not null default true,
  is_active     boolean not null default true,
  min_order     integer not null default 0 check (min_order >= 0),
  delivery_fee  integer not null default 30 check (delivery_fee >= 0),
  prep_minutes  integer not null default 30,
  created_at    timestamptz not null default now()
);
create index if not exists shops_category_idx on public.shops(category) where is_active;

create table if not exists public.items (
  id            uuid primary key default gen_random_uuid(),
  shop_id       uuid not null references public.shops(id) on delete cascade,
  section       text not null default 'Popular',
  name          text not null,
  description   text,
  price         integer not null check (price >= 0),   -- whole rupees
  unit          text,
  image_url     text,
  is_veg        boolean,
  rx_required   boolean not null default false,        -- pharmacy: prescription needed
  is_available  boolean not null default true,
  sort_order    integer not null default 0,
  created_at    timestamptz not null default now()
);
create index if not exists items_shop_idx on public.items(shop_id);

-- ───────────────────────── Orders ─────────────────────────
create sequence if not exists public.order_no_seq start 1001;

create table if not exists public.orders (
  id                   uuid primary key default gen_random_uuid(),
  order_no             integer not null default nextval('public.order_no_seq'),
  customer_id          uuid not null references public.profiles(id),
  shop_id              uuid not null references public.shops(id),
  rider_id             uuid references public.profiles(id),
  status               text not null default 'placed' check (status in ('placed','accepted','preparing','out_for_delivery','delivered','cancelled')),
  subtotal             integer not null,
  delivery_fee         integer not null,
  total                integer not null,
  payment_method       text not null check (payment_method in ('cod','online')),
  payment_status       text not null default 'pending' check (payment_status in ('pending','paid','failed','refunded')),
  razorpay_order_id    text,
  razorpay_payment_id  text,
  customer_name        text not null,
  phone                text not null,
  address              text not null,
  area                 text,
  notes                text,
  cancel_reason        text,
  rider_name           text,
  rider_phone          text,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
create index if not exists orders_customer_idx on public.orders(customer_id, created_at desc);
create index if not exists orders_shop_idx on public.orders(shop_id, created_at desc);

create table if not exists public.order_items (
  id        uuid primary key default gen_random_uuid(),
  order_id  uuid not null references public.orders(id) on delete cascade,
  item_id   uuid references public.items(id) on delete set null,
  name      text not null,
  price     integer not null,
  qty       integer not null check (qty > 0)
);
create index if not exists order_items_order_idx on public.order_items(order_id);

-- Express / Pick & Drop requests (no catalogue — team quotes and assigns a rider)
create table if not exists public.delivery_requests (
  id              uuid primary key default gen_random_uuid(),
  request_no      integer generated always as identity (start with 5001),
  customer_id     uuid not null references public.profiles(id),
  type            text not null check (type in ('express','pickdrop')),
  pickup_address  text not null,
  drop_address    text not null,
  description     text not null,
  customer_name   text not null,
  phone           text not null,
  status          text not null default 'received' check (status in ('received','quoted','assigned','picked_up','delivered','cancelled')),
  quote           integer,
  rider_id        uuid references public.profiles(id),
  admin_note      text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
drop trigger if exists orders_touch on public.orders;
create trigger orders_touch before update on public.orders for each row execute function public.touch_updated_at();
drop trigger if exists requests_touch on public.delivery_requests;
create trigger requests_touch before update on public.delivery_requests for each row execute function public.touch_updated_at();

-- ───────────────────────── place_order(): server-side pricing ─────────────────────────
-- The browser never sends prices. We re-read them from `items` so totals can't be tampered with.
create or replace function public.place_order(
  p_shop_id uuid, p_items jsonb, p_name text, p_phone text,
  p_address text, p_area text, p_notes text, p_payment_method text
) returns public.orders
language plpgsql security definer set search_path = public as $$
declare
  v_shop   public.shops;
  v_sub    integer := 0;
  v_row    record;
  v_order  public.orders;
  v_count  integer := 0;
begin
  if auth.uid() is null then raise exception 'Please log in to place an order.'; end if;
  if p_payment_method not in ('cod','online') then raise exception 'Invalid payment method.'; end if;
  if coalesce(trim(p_name),'') = '' or coalesce(trim(p_address),'') = '' then raise exception 'Name and address are required.'; end if;
  if coalesce(regexp_replace(p_phone, '\D', '', 'g'),'') !~ '^(91)?[6-9][0-9]{9}$' then raise exception 'Enter a valid 10-digit mobile number.'; end if;

  select * into v_shop from public.shops where id = p_shop_id and is_active;
  if not found then raise exception 'This shop is not available.'; end if;
  if not v_shop.is_open then raise exception 'This shop is currently closed.'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'Your cart is empty.'; end if;

  -- price check + subtotal
  for v_row in
    select i.id, i.name, i.price, i.is_available, i.shop_id, greatest(least((e->>'qty')::int, 25), 0) as qty
    from jsonb_array_elements(p_items) e
    join public.items i on i.id = (e->>'item_id')::uuid
  loop
    if v_row.shop_id <> p_shop_id then raise exception 'Cart contains an item from another shop.'; end if;
    if not v_row.is_available then raise exception '% is currently unavailable.', v_row.name; end if;
    if v_row.qty > 0 then v_sub := v_sub + v_row.price * v_row.qty; v_count := v_count + 1; end if;
  end loop;
  if v_count = 0 then raise exception 'Your cart is empty.'; end if;
  if v_sub < v_shop.min_order then raise exception 'Minimum order for this shop is ₹%.', v_shop.min_order; end if;

  insert into public.orders (customer_id, shop_id, subtotal, delivery_fee, total, payment_method,
                             customer_name, phone, address, area, notes)
  values (auth.uid(), p_shop_id, v_sub, v_shop.delivery_fee, v_sub + v_shop.delivery_fee, p_payment_method,
          trim(p_name), regexp_replace(p_phone, '\D', '', 'g'), trim(p_address), nullif(trim(p_area),''), nullif(trim(p_notes),''))
  returning * into v_order;

  insert into public.order_items (order_id, item_id, name, price, qty)
  select v_order.id, i.id, i.name, i.price, greatest(least((e->>'qty')::int, 25), 0)
  from jsonb_array_elements(p_items) e join public.items i on i.id = (e->>'item_id')::uuid
  where greatest(least((e->>'qty')::int, 25), 0) > 0;

  return v_order;
end $$;

-- customers may cancel their own order only while it is still 'placed' and unpaid-online
create or replace function public.cancel_my_order(p_order_id uuid, p_reason text default null)
returns public.orders language plpgsql security definer set search_path = public as $$
declare v public.orders;
begin
  update public.orders set status = 'cancelled', cancel_reason = coalesce(p_reason,'Cancelled by customer')
   where id = p_order_id and customer_id = auth.uid() and status = 'placed'
   returning * into v;
  if not found then raise exception 'This order can no longer be cancelled.'; end if;
  return v;
end $$;

-- ───────────────────────── Row Level Security ─────────────────────────
alter table public.profiles          enable row level security;
alter table public.shops             enable row level security;
alter table public.items             enable row level security;
alter table public.orders            enable row level security;
alter table public.order_items       enable row level security;
alter table public.delivery_requests enable row level security;

-- profiles: read/update own (role can't be changed by the user), admin reads all
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select using (id = auth.uid() or public.is_admin());
drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles for update using (id = auth.uid() or public.is_admin())
  with check (public.is_admin() or (id = auth.uid() and role = (select role from public.profiles where id = auth.uid())));

-- shops & items: public read of active shops; owners manage their own; admin manages all
drop policy if exists shops_public_read on public.shops;
create policy shops_public_read on public.shops for select using (is_active or owner_id = auth.uid() or public.is_admin());
drop policy if exists shops_admin_all on public.shops;
create policy shops_admin_all on public.shops for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists shops_owner_update on public.shops;
create policy shops_owner_update on public.shops for update using (owner_id = auth.uid()) with check (owner_id = auth.uid());

drop policy if exists items_public_read on public.items;
create policy items_public_read on public.items for select using (
  exists (select 1 from public.shops s where s.id = shop_id and (s.is_active or s.owner_id = auth.uid())) or public.is_admin());
drop policy if exists items_manage on public.items;
create policy items_manage on public.items for all
  using (public.is_admin() or exists (select 1 from public.shops s where s.id = shop_id and s.owner_id = auth.uid()))
  with check (public.is_admin() or exists (select 1 from public.shops s where s.id = shop_id and s.owner_id = auth.uid()));

-- orders: customer sees own; shop owner sees their shops'; rider sees assigned; admin all.
drop policy if exists orders_select on public.orders;
create policy orders_select on public.orders for select using (
  customer_id = auth.uid() or rider_id = auth.uid() or public.is_admin()
  or exists (select 1 from public.shops s where s.id = shop_id and s.owner_id = auth.uid()));
drop policy if exists orders_update_staff on public.orders;
create policy orders_update_staff on public.orders for update using (
  public.is_admin() or rider_id = auth.uid()
  or exists (select 1 from public.shops s where s.id = shop_id and s.owner_id = auth.uid()));
-- (no INSERT policy: orders are created only through place_order())

-- stop non-admins from tampering with money/payment columns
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
drop trigger if exists orders_guard on public.orders;
create trigger orders_guard before update on public.orders for each row execute function public.guard_order_update();

drop policy if exists order_items_select on public.order_items;
create policy order_items_select on public.order_items for select using (
  exists (select 1 from public.orders o where o.id = order_id and (
    o.customer_id = auth.uid() or o.rider_id = auth.uid() or public.is_admin()
    or exists (select 1 from public.shops s where s.id = o.shop_id and s.owner_id = auth.uid()))));

-- delivery requests
drop policy if exists req_insert on public.delivery_requests;
create policy req_insert on public.delivery_requests for insert with check (customer_id = auth.uid());
drop policy if exists req_select on public.delivery_requests;
create policy req_select on public.delivery_requests for select using (customer_id = auth.uid() or rider_id = auth.uid() or public.is_admin());
drop policy if exists req_update on public.delivery_requests;
create policy req_update on public.delivery_requests for update using (public.is_admin() or rider_id = auth.uid());

-- list riders for the admin assignment dropdown
create or replace function public.list_riders() returns table (id uuid, full_name text, phone text)
language sql stable security definer set search_path = public as $$
  select id, full_name, phone from public.profiles where role = 'rider' and public.is_admin()
$$;


-- admin tools: change a user's role / assign a shop owner by email (admin only)
create or replace function public.admin_set_role(p_email text, p_role text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Only admin can do this.'; end if;
  if p_role not in ('customer','shop_owner','rider','admin') then raise exception 'Invalid role.'; end if;
  update public.profiles set role = p_role where id = (select id from auth.users where lower(email) = lower(trim(p_email)));
  if not found then raise exception 'No user with that email. Ask them to sign up first.'; end if;
end $$;

create or replace function public.admin_assign_shop_owner(p_shop uuid, p_email text) returns void
language plpgsql security definer set search_path = public as $$
declare v_uid uuid;
begin
  if not public.is_admin() then raise exception 'Only admin can do this.'; end if;
  select id into v_uid from auth.users where lower(email) = lower(trim(p_email));
  if v_uid is null then raise exception 'No user with that email. Ask them to sign up first.'; end if;
  update public.shops set owner_id = v_uid where id = p_shop;
  update public.profiles set role = 'shop_owner' where id = v_uid and role = 'customer';
end $$;


-- ───────────────────────── Website forms: partner / rider applications & contact messages ─────────────────────────
create table if not exists public.leads (
  id          uuid primary key default gen_random_uuid(),
  lead_no     integer generated always as identity (start with 1),
  kind        text not null check (kind in ('partner','rider','contact')),
  name        text not null check (char_length(name) between 1 and 120),
  phone       text,
  email       text,
  details     jsonb not null default '{}'::jsonb,   -- business name, category, vehicle, message, etc.
  status      text not null default 'new' check (status in ('new','contacted','approved','rejected','closed')),
  admin_note  text,
  created_at  timestamptz not null default now()
);
create index if not exists leads_kind_idx on public.leads(kind, created_at desc);
alter table public.leads enable row level security;
drop policy if exists leads_insert_public on public.leads;
create policy leads_insert_public on public.leads for insert to anon, authenticated
  with check (status = 'new' and admin_note is null and char_length(details::text) < 4000);
drop policy if exists leads_admin_select on public.leads;
create policy leads_admin_select on public.leads for select using (public.is_admin());
drop policy if exists leads_admin_update on public.leads;
create policy leads_admin_update on public.leads for update using (public.is_admin()) with check (public.is_admin());
grant insert on public.leads to anon, authenticated;
grant select, update on public.leads to authenticated;

-- Cash on delivery: when an order is marked delivered, mark it paid (runs after guard_order_update, name sorts later)
create or replace function public.cod_mark_paid() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'delivered' and new.payment_method = 'cod' and new.payment_status = 'pending' then
    new.payment_status := 'paid';
  end if;
  return new;
end $$;
drop trigger if exists orders_zz_cod_paid on public.orders;
create trigger orders_zz_cod_paid before update on public.orders for each row execute function public.cod_mark_paid();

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


-- Setup check used by /diagnose.html (returns only booleans and a count, no personal data)
create or replace function public.pahunch_health() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'schema', 2,
    'leads', to_regclass('public.leads') is not null,
    'profile_address', exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'address'),
    'rider_info', exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'orders' and column_name = 'rider_name'),
    'place_order', exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'place_order'),
    'active_shops', (select count(*) from public.shops where is_active))
$$;
grant execute on function public.pahunch_health() to anon, authenticated;

-- grants
grant usage on schema public to anon, authenticated;
grant select on public.shops, public.items to anon, authenticated;
grant select, update on public.profiles, public.orders to authenticated;
grant select on public.order_items to authenticated;
grant select, insert, update on public.delivery_requests to authenticated;
grant insert, update, delete on public.shops, public.items to authenticated;
grant execute on function public.place_order, public.cancel_my_order, public.list_riders, public.admin_set_role, public.admin_assign_shop_owner to authenticated;

-- ───────────────────────── After you sign up, make yourself admin ─────────────────────────
-- update public.profiles set role = 'admin' where id = (select id from auth.users where email = 'YOUR_EMAIL');
