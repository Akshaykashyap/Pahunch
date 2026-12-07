-- PAHUNCH update 001 — saved delivery address on the customer dashboard.
-- Run once in Supabase → SQL Editor if you installed schema.sql BEFORE this update. Safe to run again.
alter table public.profiles add column if not exists address text;
alter table public.profiles add column if not exists area text;
-- Setup check used by /diagnose.html (returns only booleans and a count, no personal data)
create or replace function public.pahunch_health() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'schema', 2,
    'leads', to_regclass('public.leads') is not null,
    'profile_address', exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'address'),
    'place_order', exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'place_order'),
    'active_shops', (select count(*) from public.shops where is_active))
$$;
grant execute on function public.pahunch_health() to anon, authenticated;

notify pgrst, 'reload schema';
