-- Tests for the foundations migration. Each block raises an exception on failure.
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000001', 'owner@example.com'),
  ('00000000-0000-0000-0000-000000000002', 'helper@example.com');

do $$
begin
  if (select role from public.profiles where user_id = '00000000-0000-0000-0000-000000000001') <> 'owner' then
    raise exception 'first user should be owner';
  end if;
  if (select role from public.profiles where user_id = '00000000-0000-0000-0000-000000000002') <> 'viewer' then
    raise exception 'second user should be viewer';
  end if;
  if (select theme from public.user_preferences where user_id = '00000000-0000-0000-0000-000000000001') <> 'dark' then
    raise exception 'default theme should be dark';
  end if;
  if (select vat_registered from public.current_business_settings) then
    raise exception 'business should start as not VAT-registered';
  end if;
end $$;

-- As the viewer: can't add business settings, can't see the owner's preferences.
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';

do $$
begin
  begin
    insert into public.business_settings (vat_registered) values (true);
    raise exception 'viewer should not be able to change business settings';
  exception when insufficient_privilege then null;
  end;
  if exists (select 1 from public.user_preferences where user_id = '00000000-0000-0000-0000-000000000001') then
    raise exception 'viewer can see another user''s preferences';
  end if;
  update public.user_preferences set theme = 'light' where user_id = '00000000-0000-0000-0000-000000000002';
  if (select theme from public.user_preferences where user_id = '00000000-0000-0000-0000-000000000002') <> 'light' then
    raise exception 'viewer should be able to change own theme';
  end if;
  if exists (select 1 from public.audit_log) then
    raise exception 'viewer should not see the audit log';
  end if;
end $$;

-- As the owner: can add settings, and the change is audited.
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';

do $$
begin
  insert into public.business_settings (min_margin_pct) values (25);
  if not exists (select 1 from public.audit_log where table_name = 'business_settings' and action = 'INSERT' and after ->> 'min_margin_pct' = '25.00') then
    raise exception 'settings change was not audited';
  end if;
end $$;

rollback;
select 'foundations tests passed' as result;
