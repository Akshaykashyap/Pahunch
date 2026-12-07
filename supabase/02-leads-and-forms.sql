-- PAHUNCH — website forms stored in the database (run AFTER schema.sql; safe to re-run)
-- Partner With Us form, Delivery Partner form and Contact form now save here so the admin panel can follow up.

create table if not exists public.partner_leads (
  id            uuid primary key default gen_random_uuid(),
  business_name text not null check (char_length(business_name) between 2 and 120),
  owner_name    text not null check (char_length(owner_name) between 2 and 120),
  category      text not null check (category in ('Grocery','Restaurant','Pharmacy','Retail','Other')),
  phone         text not null check (phone ~ '^[6-9][0-9]{9}$'),
  email         text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$' and char_length(email) <= 160),
  location      text not null check (char_length(location) between 2 and 200),
  message       text check (char_length(message) <= 1500),
  status        text not null default 'new' check (status in ('new','contacted','approved','rejected')),
  admin_note    text,
  created_at    timestamptz not null default now()
);

create table if not exists public.rider_leads (
  id            uuid primary key default gen_random_uuid(),
  full_name     text not null check (char_length(full_name) between 2 and 120),
  phone         text not null check (phone ~ '^[6-9][0-9]{9}$'),
  location      text not null check (char_length(location) between 2 and 200),
  vehicle       text not null check (vehicle in ('Motorcycle','Scooter','Electric scooter','Bicycle','Other')),
  availability  text not null check (availability in ('Full-time','Part-time','Weekends only','Flexible hours')),
  status        text not null default 'new' check (status in ('new','contacted','approved','rejected')),
  admin_note    text,
  created_at    timestamptz not null default now()
);

create table if not exists public.contact_messages (
  id            uuid primary key default gen_random_uuid(),
  full_name     text not null check (char_length(full_name) between 2 and 120),
  email         text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$' and char_length(email) <= 160),
  phone         text check (phone is null or phone ~ '^[6-9][0-9]{9}$'),
  subject       text not null check (char_length(subject) between 2 and 160),
  message       text not null check (char_length(message) between 2 and 2000),
  status        text not null default 'new' check (status in ('new','contacted','closed')),
  admin_note    text,
  created_at    timestamptz not null default now()
);

alter table public.partner_leads    enable row level security;
alter table public.rider_leads      enable row level security;
alter table public.contact_messages enable row level security;

-- Anyone (even logged-out visitors) may SUBMIT a form, but only admin can read or update.
do $$ declare t text; begin
  foreach t in array array['partner_leads','rider_leads','contact_messages'] loop
    execute format('drop policy if exists %I on public.%I', t || '_insert', t);
    execute format('create policy %I on public.%I for insert to anon, authenticated with check (status = ''new'' and admin_note is null)', t || '_insert', t);
    execute format('drop policy if exists %I on public.%I', t || '_admin_select', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.is_admin())', t || '_admin_select', t);
    execute format('drop policy if exists %I on public.%I', t || '_admin_update', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.is_admin()) with check (public.is_admin())', t || '_admin_update', t);
    execute format('grant insert on public.%I to anon, authenticated', t);
    execute format('grant select, update on public.%I to authenticated', t);
  end loop;
end $$;
