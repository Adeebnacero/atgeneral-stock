-- Keep internal functions out of the public API.
-- has_role moves to a private schema the REST API doesn't expose; trigger functions can't be called directly.

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create or replace function private.has_role(allowed public.app_role[])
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

revoke all on function private.has_role(public.app_role[]) from public, anon;
grant execute on function private.has_role(public.app_role[]) to authenticated;

drop policy "profiles: read own or owner reads all" on public.profiles;
create policy "profiles: read own or owner reads all" on public.profiles
  for select to authenticated
  using (user_id = (select auth.uid()) or (select private.has_role(array['owner']::public.app_role[])));

drop policy "profiles: owner updates" on public.profiles;
create policy "profiles: owner updates" on public.profiles
  for update to authenticated
  using ((select private.has_role(array['owner']::public.app_role[])))
  with check ((select private.has_role(array['owner']::public.app_role[])));

drop policy "settings: owner inserts" on public.business_settings;
create policy "settings: owner inserts" on public.business_settings
  for insert to authenticated
  with check ((select private.has_role(array['owner']::public.app_role[])));

drop policy "audit: owner reads" on public.audit_log;
create policy "audit: owner reads" on public.audit_log
  for select to authenticated
  using ((select private.has_role(array['owner']::public.app_role[])));

drop function public.has_role(public.app_role[]);

revoke execute on function public.audit_row() from public, anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.set_updated_at() from public, anon, authenticated;
