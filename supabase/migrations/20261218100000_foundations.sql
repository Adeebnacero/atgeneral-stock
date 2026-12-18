-- Phase 0: foundations. Roles, profiles, per-user preferences, business settings, audit log.
-- Every table has row-level security on. Clients never write the audit log directly.

create type public.app_role as enum ('owner', 'manager', 'clerk', 'viewer');
create type public.theme_mode as enum ('dark', 'light', 'system');

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Profiles: one per signed-in person, with their role
-- ---------------------------------------------------------------------------

create table public.profiles (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  full_name  text,
  role       public.app_role not null default 'viewer',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- Role check used by policies. Security definer so it can read profiles under RLS.
create or replace function public.has_role(allowed public.app_role[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.user_id = (select auth.uid()) and p.role = any (allowed)
  );
$$;

revoke all on function public.has_role(public.app_role[]) from public;
grant execute on function public.has_role(public.app_role[]) to authenticated;

-- ---------------------------------------------------------------------------
-- Per-user preferences (theme)
-- ---------------------------------------------------------------------------

create table public.user_preferences (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  theme      public.theme_mode not null default 'dark',
  updated_at timestamptz not null default now()
);

create trigger user_preferences_updated_at before update on public.user_preferences
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Business settings: dated rows, the latest one in effect applies
-- ---------------------------------------------------------------------------

create table public.business_settings (
  id              uuid primary key default gen_random_uuid(),
  vat_registered  boolean not null default false,
  base_currency   char(3) not null default 'ZAR',
  rounding_rule   text not null default 'x9.99' check (rounding_rule in ('x9.99', 'none')),
  min_margin_pct  numeric(6, 2) not null default 20 check (min_margin_pct >= 0 and min_margin_pct < 100),
  effective_from  date not null default current_date,
  created_at      timestamptz not null default now(),
  created_by      uuid references auth.users (id) default auth.uid()
);

create index business_settings_effective_idx on public.business_settings (effective_from desc, created_at desc);

create view public.current_business_settings
with (security_invoker = true) as
  select *
  from public.business_settings
  where effective_from <= current_date
  order by effective_from desc, created_at desc
  limit 1;

insert into public.business_settings (vat_registered, base_currency, rounding_rule, min_margin_pct, effective_from, created_by)
values (false, 'ZAR', 'x9.99', 20, date '2026-01-01', null);

-- ---------------------------------------------------------------------------
-- Audit log: before and after values for every change to audited tables
-- ---------------------------------------------------------------------------

create table public.audit_log (
  id         bigint generated always as identity primary key,
  table_name text not null,
  row_id     text,
  action     text not null check (action in ('INSERT', 'UPDATE', 'DELETE')),
  before     jsonb,
  after      jsonb,
  user_id    uuid default auth.uid(),
  at         timestamptz not null default now()
);

create index audit_log_table_row_idx on public.audit_log (table_name, row_id);
create index audit_log_at_idx on public.audit_log (at desc);

create or replace function public.audit_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  pk text := tg_argv[0];
begin
  insert into public.audit_log (table_name, row_id, action, before, after)
  values (
    tg_table_name,
    case when tg_op = 'DELETE' then to_jsonb(old) ->> pk else to_jsonb(new) ->> pk end,
    tg_op,
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end
  );
  return coalesce(new, old);
end;
$$;

revoke all on function public.audit_row() from public;

create trigger audit_business_settings after insert or update or delete on public.business_settings
  for each row execute function public.audit_row('id');
create trigger audit_profiles after insert or update or delete on public.profiles
  for each row execute function public.audit_row('user_id');

-- ---------------------------------------------------------------------------
-- New sign-ins: create profile and preferences. The very first user is the owner.
-- Sign-ups are switched off in Supabase Auth; accounts are added from the dashboard.
-- ---------------------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  first_user boolean;
begin
  perform pg_advisory_xact_lock(hashtext('atg_first_user'));
  select not exists (select 1 from public.profiles) into first_user;

  insert into public.profiles (user_id, full_name, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    case when first_user then 'owner'::public.app_role else 'viewer'::public.app_role end
  );
  insert into public.user_preferences (user_id) values (new.id);
  return new;
end;
$$;

revoke all on function public.handle_new_user() from public;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.user_preferences enable row level security;
alter table public.business_settings enable row level security;
alter table public.audit_log enable row level security;

-- Profiles: everyone sees their own; the owner sees and manages all.
create policy "profiles: read own or owner reads all" on public.profiles
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.has_role(array['owner']::public.app_role[])));

create policy "profiles: owner updates" on public.profiles
  for update to authenticated
  using ((select public.has_role(array['owner']::public.app_role[])))
  with check ((select public.has_role(array['owner']::public.app_role[])));

-- Preferences: each person reads and changes only their own.
create policy "preferences: read own" on public.user_preferences
  for select to authenticated using (user_id = (select auth.uid()));
create policy "preferences: insert own" on public.user_preferences
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "preferences: update own" on public.user_preferences
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Business settings: any signed-in person reads; only the owner adds a new dated row.
create policy "settings: signed-in read" on public.business_settings
  for select to authenticated using (true);
create policy "settings: owner inserts" on public.business_settings
  for insert to authenticated
  with check ((select public.has_role(array['owner']::public.app_role[])));

-- Audit log: owner reads; nobody writes from the app (triggers do).
create policy "audit: owner reads" on public.audit_log
  for select to authenticated
  using ((select public.has_role(array['owner']::public.app_role[])));

-- Nothing here is for anonymous visitors.
revoke all on public.profiles, public.user_preferences, public.business_settings, public.audit_log from anon;
revoke all on public.current_business_settings from anon;
revoke insert, update, delete on public.audit_log from authenticated;
