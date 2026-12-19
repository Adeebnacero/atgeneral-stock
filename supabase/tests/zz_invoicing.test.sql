-- Quotes and invoices: numbering on issue, locking, conversion, totals, access.
begin;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000001', 'owner@example.com'),
  ('00000000-0000-0000-0000-000000000002', 'viewer@example.com');
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';

do $$
declare
  c uuid; q uuid; inv uuid; d2 uuid; r record;
begin
  if (select email from public.business_profile) <> 'atgeneralinfo@gmail.com' then raise exception 'business profile not seeded'; end if;
  update public.business_profile set bank_name = 'FNB';

  insert into public.customers (name, email) values ('Cape Padel Club', 'club@example.com') returning id into c;
  insert into public.documents (kind, customer_id, bill_to_name, discount, delivery) values ('quote', c, 'Cape Padel Club', 10, 50) returning id into q;
  if (select number from public.documents where id = q) is not null then raise exception 'drafts should have no number'; end if;

  begin
    update public.documents set status = 'issued' where id = q;
    raise exception 'issuing without lines should be refused';
  exception when check_violation then null;
  end;

  insert into public.document_lines (document_id, sort_order, description, qty, unit_price) values
    (q, 1, 'Grip socks', 3, 79.99), (q, 2, 'Racket restringing (service)', 1.5, 120);
  select * into r from public.document_list where id = q;
  if r.subtotal <> 419.97 or r.total <> 459.97 then raise exception 'totals wrong: %', row_to_json(r); end if;

  update public.documents set status = 'issued' where id = q;
  if (select number from public.documents where id = q) <> 'QUO-0001' then raise exception 'quote number wrong: %', (select number from public.documents where id = q); end if;

  begin
    update public.documents set discount = 0 where id = q;
    raise exception 'issued quote should be locked';
  exception when check_violation then null;
  end;
  begin
    update public.document_lines set qty = 9 where document_id = q;
    raise exception 'issued lines should be locked';
  exception when check_violation then null;
  end;
  begin
    delete from public.documents where id = q;
    raise exception 'issued documents should not be deletable';
  exception when check_violation then null;
  end;

  inv := public.convert_quote_to_invoice(q);
  if (select status from public.documents where id = q) <> 'accepted' then raise exception 'quote should be accepted'; end if;
  select * into r from public.document_list where id = inv;
  if r.kind <> 'invoice' or r.status <> 'draft' or r.total <> 459.97 or r.line_count <> 2 then raise exception 'conversion wrong: %', row_to_json(r); end if;

  update public.documents set status = 'issued' where id = inv;
  if (select number from public.documents where id = inv) <> 'INV-0001' then raise exception 'invoice number wrong'; end if;

  begin
    update public.documents set status = 'paid' where id = inv;
    raise exception 'paid without a date should be refused';
  exception when check_violation then null;
  end;
  update public.documents set status = 'paid', paid_on = current_date, payment_method = 'eft' where id = inv;
  update public.documents set status = 'issued' where id = inv;
  if (select paid_on from public.documents where id = inv) is not null then raise exception 'marking unpaid should clear payment'; end if;

  -- A deleted draft leaves no gap in numbering.
  insert into public.documents (kind, bill_to_name) values ('invoice', 'Walk-in') returning id into d2;
  insert into public.document_lines (document_id, description, qty, unit_price) values (d2, 'Tape', 1, 15);
  delete from public.documents where id = d2;
  insert into public.documents (kind, bill_to_name) values ('invoice', 'Walk-in') returning id into d2;
  insert into public.document_lines (document_id, description, qty, unit_price) values (d2, 'Tape', 1, 15);
  update public.documents set status = 'issued' where id = d2;
  if (select number from public.documents where id = d2) <> 'INV-0002' then raise exception 'numbering gap'; end if;
  update public.documents set status = 'cancelled' where id = d2;
  begin
    update public.documents set status = 'issued' where id = d2;
    raise exception 'cancelled should stay cancelled';
  exception when check_violation then null;
  end;
end $$;

set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
do $$
begin
  if (select count(*) from public.document_list) = 0 then raise exception 'viewer should read documents'; end if;
  update public.business_profile set bank_name = 'Hacked';
  if (select bank_name from public.business_profile) = 'Hacked' then raise exception 'viewer changed business details'; end if;
  begin
    insert into public.customers (name) values ('Viewer customer');
    raise exception 'viewer should not add customers';
  exception when insufficient_privilege then null;
  end;
end $$;

rollback;
select 'invoicing tests passed' as result;
