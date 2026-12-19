-- Customer quotes and invoices.
-- Business details for the documents, a customer list, and one documents table for quotes and invoices.
-- Lines can be a product or a free-text service. Invoices don't move stock (Adeeb records stock separately).
-- Numbers are given when a document is issued, so drafts never leave gaps: QUO-0001, INV-0001.

create type public.document_kind as enum ('quote', 'invoice');
create type public.document_status as enum ('draft', 'issued', 'accepted', 'declined', 'paid', 'cancelled');
create type public.payment_method as enum ('eft', 'cash', 'card', 'other');

-- ---------------------------------------------------------------------------
-- Business details (one row)
-- ---------------------------------------------------------------------------

create table public.business_profile (
  id                 boolean primary key default true check (id),
  trading_name       text not null default 'ATGeneral' check (length(btrim(trading_name)) between 1 and 120),
  legal_name         text check (length(legal_name) <= 160),
  registration_no    text check (length(registration_no) <= 40),
  address            text check (length(address) <= 400),
  email              text check (length(email) <= 254),
  phone              text check (length(phone) <= 40),
  website            text check (length(website) <= 254),
  bank_name          text check (length(bank_name) <= 80),
  bank_account_name  text check (length(bank_account_name) <= 120),
  bank_account_no    text check (length(bank_account_no) <= 40),
  bank_branch_code   text check (length(bank_branch_code) <= 20),
  payment_terms_days integer not null default 7 check (payment_terms_days between 0 and 365),
  quote_valid_days   integer not null default 30 check (quote_valid_days between 1 and 365),
  invoice_footer     text check (length(invoice_footer) <= 1000),
  updated_at         timestamptz not null default now()
);
insert into public.business_profile (trading_name, address, email)
values ('ATGeneral', E'Cape Town\nSouth Africa', 'atgeneralinfo@gmail.com');

create trigger business_profile_updated_at before update on public.business_profile
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Customers
-- ---------------------------------------------------------------------------

create table public.customers (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (length(btrim(name)) between 1 and 160),
  contact_name text check (length(contact_name) <= 120),
  email        text check (length(email) <= 254),
  phone        text check (length(phone) <= 40),
  address      text check (length(address) <= 400),
  vat_no       text check (length(vat_no) <= 40),
  notes        text check (length(notes) <= 2000),
  active       boolean not null default true,
  created_at   timestamptz not null default now(),
  created_by   uuid references auth.users (id) default auth.uid(),
  updated_at   timestamptz not null default now()
);
create index customers_name_idx on public.customers (lower(name));
create trigger customers_updated_at before update on public.customers
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Quotes and invoices
-- ---------------------------------------------------------------------------

create sequence public.quote_no_seq start 1;
create sequence public.invoice_no_seq start 1;

create table public.documents (
  id                uuid primary key default gen_random_uuid(),
  kind              public.document_kind not null,
  number            text unique,
  status            public.document_status not null default 'draft',
  customer_id       uuid references public.customers (id) on delete set null,
  -- Who it's addressed to, copied onto the document so later customer edits don't change it.
  bill_to_name      text check (length(bill_to_name) <= 160),
  bill_to_email     text check (length(bill_to_email) <= 254),
  bill_to_phone     text check (length(bill_to_phone) <= 40),
  bill_to_address   text check (length(bill_to_address) <= 400),
  bill_to_vat_no    text check (length(bill_to_vat_no) <= 40),
  issue_date        date not null default current_date,
  -- Invoice: payment due. Quote: valid until.
  due_date          date,
  reference         text check (length(reference) <= 80),
  notes             text check (length(notes) <= 2000),
  discount          numeric(14, 2) not null default 0 check (discount >= 0),
  delivery          numeric(14, 2) not null default 0 check (delivery >= 0),
  issued_at         timestamptz,
  sent_at           timestamptz,
  sent_to           text,
  paid_on           date,
  payment_method    public.payment_method,
  payment_reference text check (length(payment_reference) <= 80),
  from_quote_id     uuid references public.documents (id) on delete set null,
  created_at        timestamptz not null default now(),
  created_by        uuid references auth.users (id) default auth.uid(),
  updated_at        timestamptz not null default now(),
  constraint documents_status_fits_kind check (
    (kind = 'quote' and status in ('draft', 'issued', 'accepted', 'declined', 'cancelled'))
    or (kind = 'invoice' and status in ('draft', 'issued', 'paid', 'cancelled'))
  ),
  constraint documents_number_when_issued check ((status = 'draft') = (number is null)),
  constraint documents_paid_details check ((status = 'paid') = (paid_on is not null))
);
create index documents_kind_status_idx on public.documents (kind, status, issue_date desc);
create index documents_customer_idx on public.documents (customer_id);
create index documents_from_quote_idx on public.documents (from_quote_id);

create table public.document_lines (
  id          uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents (id) on delete cascade,
  sort_order  integer not null default 0,
  product_id  uuid references public.products (id) on delete set null,
  description text not null check (length(btrim(description)) between 1 and 500),
  qty         numeric(12, 2) not null check (qty > 0),
  unit_price  numeric(14, 2) not null check (unit_price >= 0),
  line_total  numeric(14, 2) generated always as (round(qty * unit_price, 2)) stored
);
create index document_lines_document_idx on public.document_lines (document_id, sort_order);
create index document_lines_product_idx on public.document_lines (product_id);

create trigger documents_updated_at before update on public.documents
  for each row execute function public.set_updated_at();

-- Issued documents are locked, apart from status and payment details. Numbers are given on issue.
create or replace function public.documents_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  editable text[] := array['status', 'paid_on', 'payment_method', 'payment_reference', 'sent_at', 'sent_to', 'updated_at'];
  k text;
begin
  if tg_op = 'DELETE' then
    if old.status <> 'draft' then
      raise exception 'Only drafts can be deleted. Cancel it instead.' using errcode = 'check_violation';
    end if;
    return old;
  end if;

  if tg_op = 'INSERT' then
    new.status := 'draft';
    new.number := null;
    return new;
  end if;

  if new.kind is distinct from old.kind then
    raise exception 'A quote can''t become an invoice. Use Convert to invoice.' using errcode = 'check_violation';
  end if;

  -- Draft to issued: give the next number.
  if old.status = 'draft' and new.status <> 'draft' then
    if new.status <> 'issued' then
      raise exception 'Issue the document first' using errcode = 'check_violation';
    end if;
    if not exists (select 1 from public.document_lines where document_id = new.id) then
      raise exception 'Add at least one line before issuing' using errcode = 'check_violation';
    end if;
    if coalesce(btrim(new.bill_to_name), '') = '' then
      raise exception 'Add who it''s for before issuing' using errcode = 'check_violation';
    end if;
    new.number := case new.kind
      when 'quote' then 'QUO-' || lpad(nextval('public.quote_no_seq')::text, 4, '0')
      else 'INV-' || lpad(nextval('public.invoice_no_seq')::text, 4, '0') end;
    new.issued_at := now();
    return new;
  end if;

  if old.status <> 'draft' then
    if new.status = 'draft' then
      raise exception 'An issued document can''t go back to draft. Cancel it and make a copy instead.' using errcode = 'check_violation';
    end if;
    if new.number is distinct from old.number or new.issued_at is distinct from old.issued_at then
      raise exception 'Document numbers can''t be changed' using errcode = 'check_violation';
    end if;
    for k in select jsonb_object_keys(to_jsonb(new)) loop
      if not k = any (editable) and (to_jsonb(new) -> k) is distinct from (to_jsonb(old) -> k) then
        raise exception 'This document has been issued, so it can''t be edited. Cancel it and make a copy instead.' using errcode = 'check_violation';
      end if;
    end loop;
    if old.status in ('cancelled', 'paid', 'accepted', 'declined') and new.status is distinct from old.status
       and not (old.status = 'paid' and new.status = 'issued') then
      raise exception 'This document is already closed' using errcode = 'check_violation';
    end if;
    if new.status = 'issued' then
      new.paid_on := null; new.payment_method := null; new.payment_reference := null;
    end if;
  end if;
  return new;
end;
$$;
create trigger documents_guard before insert or update or delete on public.documents
  for each row execute function public.documents_guard();

create or replace function public.document_lines_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (select 1 from public.documents d where d.id = coalesce(new.document_id, old.document_id) and d.status <> 'draft') then
    raise exception 'This document has been issued, so its lines can''t be changed' using errcode = 'check_violation';
  end if;
  return coalesce(new, old);
end;
$$;
create trigger document_lines_guard before insert or update or delete on public.document_lines
  for each row execute function public.document_lines_guard();

-- Quote to invoice: a new draft invoice with the same customer and lines; the quote is marked accepted.
create or replace function public.convert_quote_to_invoice(p_quote_id uuid)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  q record;
  inv uuid;
  terms integer := coalesce((select payment_terms_days from public.business_profile), 7);
begin
  select * into q from public.documents where id = p_quote_id and kind = 'quote' for update;
  if not found then raise exception 'Unknown quote' using errcode = 'no_data_found'; end if;
  if q.status not in ('draft', 'issued', 'accepted') then
    raise exception 'This quote is closed' using errcode = 'check_violation';
  end if;
  insert into public.documents (kind, customer_id, bill_to_name, bill_to_email, bill_to_phone, bill_to_address, bill_to_vat_no,
                                issue_date, due_date, reference, notes, discount, delivery, from_quote_id)
  values ('invoice', q.customer_id, q.bill_to_name, q.bill_to_email, q.bill_to_phone, q.bill_to_address, q.bill_to_vat_no,
          current_date, current_date + terms, q.reference, q.notes, q.discount, q.delivery, q.id)
  returning id into inv;
  insert into public.document_lines (document_id, sort_order, product_id, description, qty, unit_price)
  select inv, sort_order, product_id, description, qty, unit_price from public.document_lines where document_id = q.id;
  if q.status = 'issued' then
    update public.documents set status = 'accepted' where id = q.id;
  end if;
  return inv;
end;
$$;

-- Totals for lists and documents.
create view public.document_list
with (security_invoker = true) as
select d.id, d.kind, d.number, d.status, d.customer_id, d.bill_to_name, d.bill_to_email, d.issue_date, d.due_date,
       d.reference, d.discount, d.delivery, d.paid_on, d.payment_method, d.sent_at, d.from_quote_id, d.created_at,
       coalesce(t.subtotal, 0) as subtotal,
       coalesce(t.subtotal, 0) - d.discount + d.delivery as total,
       coalesce(t.line_count, 0) as line_count,
       (d.kind = 'invoice' and d.status = 'issued' and d.due_date < current_date) as overdue
from public.documents d
left join lateral (
  select sum(l.line_total) as subtotal, count(*) as line_count from public.document_lines l where l.document_id = d.id
) t on true;

-- ---------------------------------------------------------------------------
-- Audit and permissions
-- ---------------------------------------------------------------------------

create trigger audit_business_profile after insert or update or delete on public.business_profile
  for each row execute function public.audit_row('id');
create trigger audit_customers after insert or update or delete on public.customers
  for each row execute function public.audit_row('id');
create trigger audit_documents after insert or update or delete on public.documents
  for each row execute function public.audit_row('id');
create trigger audit_document_lines after insert or update or delete on public.document_lines
  for each row execute function public.audit_row('id');

do $$
declare
  t text;
begin
  foreach t in array array['customers', 'documents', 'document_lines'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('create policy "%s: signed-in read" on public.%I for select to authenticated using (true)', t, t);
    execute format('create policy "%s: editors insert" on public.%I for insert to authenticated
         with check ((select private.has_role(array[''owner'', ''manager'']::public.app_role[])))', t, t);
    execute format('create policy "%s: editors update" on public.%I for update to authenticated
         using ((select private.has_role(array[''owner'', ''manager'']::public.app_role[])))
         with check ((select private.has_role(array[''owner'', ''manager'']::public.app_role[])))', t, t);
    execute format('create policy "%s: editors delete" on public.%I for delete to authenticated
         using ((select private.has_role(array[''owner'', ''manager'']::public.app_role[])))', t, t);
  end loop;
end $$;

alter table public.business_profile enable row level security;
revoke all on public.business_profile from anon;
revoke insert, delete, truncate on public.business_profile from authenticated;
create policy "business profile: signed-in read" on public.business_profile for select to authenticated using (true);
create policy "business profile: owner updates" on public.business_profile for update to authenticated
  using ((select private.has_role(array['owner']::public.app_role[])))
  with check ((select private.has_role(array['owner']::public.app_role[])));

revoke all on public.document_list from anon;
revoke all on sequence public.quote_no_seq, public.invoice_no_seq from anon;
grant usage on sequence public.quote_no_seq, public.invoice_no_seq to authenticated;

revoke execute on function public.documents_guard() from public, anon, authenticated;
revoke execute on function public.document_lines_guard() from public, anon, authenticated;
revoke execute on function public.convert_quote_to_invoice(uuid) from public, anon;
grant execute on function public.convert_quote_to_invoice(uuid) to authenticated;
