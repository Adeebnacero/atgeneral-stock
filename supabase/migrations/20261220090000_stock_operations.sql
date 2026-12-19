-- Phase 3: day-to-day stock.
-- Sales (entered by hand, or from an issued/paid invoice), adjustments with reasons, stock takes, low stock.
-- Every change to stock goes through a function here, which writes to the append-only ledger.
-- Stock can't go below zero (apply_stock_movement refuses), so a sale of more than is on hand is blocked.

-- ---------------------------------------------------------------------------
-- Editable lists: sales channels and adjustment reasons
-- ---------------------------------------------------------------------------

create table public.sales_channels (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (length(btrim(name)) between 1 and 60),
  active     boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
create unique index sales_channels_name_key on public.sales_channels (lower(btrim(name)));
insert into public.sales_channels (name, sort_order) values ('In person', 1), ('Online', 2), ('Market', 3);

create type public.stock_direction as enum ('in', 'out');

create table public.adjustment_reasons (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (length(btrim(name)) between 1 and 60),
  direction  public.stock_direction not null,
  active     boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
create unique index adjustment_reasons_name_key on public.adjustment_reasons (lower(btrim(name)));
insert into public.adjustment_reasons (name, direction, sort_order) values
  ('Damaged', 'out', 1), ('Lost or stolen', 'out', 2), ('Sample or giveaway', 'out', 3), ('Own use', 'out', 4),
  ('Customer return', 'in', 5), ('Found', 'in', 6);

-- ---------------------------------------------------------------------------
-- Sales
-- ---------------------------------------------------------------------------

create type public.sale_status as enum ('recorded', 'reversed');
create sequence public.sale_no_seq start 1;

create table public.sales (
  id          uuid primary key default gen_random_uuid(),
  reference   text not null unique default ('SAL-' || lpad(nextval('public.sale_no_seq')::text, 4, '0')),
  sold_on     date not null default current_date,
  channel_id  uuid references public.sales_channels (id) on delete restrict,
  customer_id uuid references public.customers (id) on delete set null,
  document_id uuid references public.documents (id) on delete restrict,
  note        text check (length(note) <= 500),
  status      public.sale_status not null default 'recorded',
  reversed_at timestamptz,
  created_at  timestamptz not null default now(),
  created_by  uuid references auth.users (id) default auth.uid()
);
create index sales_sold_on_idx on public.sales (sold_on desc);
-- An invoice can be recorded as a sale once (again only after that sale is reversed).
create unique index sales_document_once on public.sales (document_id) where document_id is not null and status = 'recorded';

create table public.sale_lines (
  id         uuid primary key default gen_random_uuid(),
  sale_id    uuid not null references public.sales (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete restrict,
  qty        integer not null check (qty > 0),
  unit_price numeric(12, 2) not null check (unit_price >= 0),
  -- Average cost the stock left at, filled in by record_sale.
  unit_cost  numeric(14, 4) not null default 0 check (unit_cost >= 0),
  line_total numeric(14, 2) generated always as (round(qty * unit_price, 2)) stored,
  sort_order integer not null default 0
);
create index sale_lines_sale_idx on public.sale_lines (sale_id);
create index sale_lines_product_idx on public.sale_lines (product_id);

-- Sales and their lines are written only through record_sale / reverse_sale.
create or replace function public.sales_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if coalesce(current_setting('atg.internal', true), '') <> 'on' then
    raise exception 'Sales are recorded and reversed with the buttons on the sales screen' using errcode = 'check_violation';
  end if;
  return coalesce(new, old);
end;
$$;
create trigger sales_guard before insert or update or delete on public.sales
  for each row execute function public.sales_guard();
create trigger sale_lines_guard before insert or update or delete on public.sale_lines
  for each row execute function public.sales_guard();

-- Cost for stock coming back in that isn't a purchase (returns, found, count gains):
-- the current average, or the last cost when none is on hand.
create or replace function private.stock_in_cost(p_product uuid, p_location uuid)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select case when on_hand > 0 then avg_cost else last_unit_cost end
                   from public.stock_levels where product_id = p_product and location_id = p_location), 0);
$$;

create or replace function private.product_label(p_product uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select name || ' (' || sku || ')' from public.products where id = p_product), 'an item');
$$;

-- p: {"sold_on": "2026-12-20", "channel_id": "...", "customer_id": null, "document_id": null, "note": "",
--     "lines": [{"product_id": "...", "qty": 2, "unit_price": 149.99}, ...]}
create or replace function public.record_sale(p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  loc uuid := (select id from public.locations where is_default);
  sid uuid;
  ref text;
  doc record;
  doc_id uuid;
  doc_customer uuid;
  r record;
  have integer;
  cost numeric;
  n integer := 0;
begin
  if not private.has_role(array['owner', 'manager']::public.app_role[]) then
    raise exception 'Your account isn''t allowed to record sales' using errcode = 'insufficient_privilege';
  end if;
  if jsonb_typeof(p -> 'lines') <> 'array' or jsonb_array_length(p -> 'lines') = 0 then
    raise exception 'Add at least one item' using errcode = 'check_violation';
  end if;

  if nullif(p ->> 'document_id', '') is not null then
    select * into doc from public.documents where id = (p ->> 'document_id')::uuid;
    if not found or doc.kind <> 'invoice' or doc.status not in ('issued', 'paid') then
      raise exception 'Only issued or paid invoices can be recorded as a sale' using errcode = 'check_violation';
    end if;
    if exists (select 1 from public.sales where document_id = doc.id and status = 'recorded') then
      raise exception 'Invoice % is already recorded as a sale', doc.number using errcode = 'unique_violation';
    end if;
    doc_id := doc.id;
    doc_customer := doc.customer_id;
  end if;

  -- Check stock per product first so the message names the item.
  for r in
    select x.product_id, sum(x.qty)::integer as qty
    from jsonb_to_recordset(p -> 'lines') as x(product_id uuid, qty integer, unit_price numeric)
    group by x.product_id
  loop
    if r.product_id is null then raise exception 'Pick a product on every line' using errcode = 'check_violation'; end if;
    if r.qty is null or r.qty <= 0 then raise exception 'Quantities must be more than zero' using errcode = 'check_violation'; end if;
    select on_hand into have from public.stock_levels where product_id = r.product_id and location_id = loc;
    if coalesce(have, 0) < r.qty then
      raise exception 'Not enough stock of %: % on hand, % in this sale', private.product_label(r.product_id), coalesce(have, 0), r.qty
        using errcode = 'check_violation';
    end if;
  end loop;

  perform set_config('atg.internal', 'on', true);

  insert into public.sales (sold_on, channel_id, customer_id, document_id, note)
  values (coalesce(nullif(p ->> 'sold_on', '')::date, current_date),
          nullif(p ->> 'channel_id', '')::uuid,
          coalesce(nullif(p ->> 'customer_id', '')::uuid, doc_customer),
          doc_id,
          nullif(btrim(coalesce(p ->> 'note', '')), ''))
  returning id, reference into sid, ref;

  for r in
    select x.*, row_number() over () as rn
    from jsonb_to_recordset(p -> 'lines') as x(product_id uuid, qty integer, unit_price numeric)
  loop
    if r.unit_price is null or r.unit_price < 0 then
      raise exception 'Enter a price for every line (0 is fine)' using errcode = 'check_violation';
    end if;
    insert into public.stock_movements (product_id, location_id, type, qty, unit_cost, source_type, source_id, occurred_on, note)
    values (r.product_id, loc, 'sale', -r.qty, 0, 'sale', sid, coalesce(nullif(p ->> 'sold_on', '')::date, current_date), ref)
    returning unit_cost into cost;
    insert into public.sale_lines (sale_id, product_id, qty, unit_price, unit_cost, sort_order)
    values (sid, r.product_id, r.qty, round(r.unit_price, 2), cost, r.rn);
    n := n + 1;
  end loop;

  perform set_config('atg.internal', '', true);
  return sid;
end;
$$;

-- Puts the stock back at exactly the cost it left at, and marks the sale reversed.
create or replace function public.reverse_sale(p_sale uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  loc uuid := (select id from public.locations where is_default);
  s record;
  l record;
begin
  if not private.has_role(array['owner', 'manager']::public.app_role[]) then
    raise exception 'Your account isn''t allowed to reverse sales' using errcode = 'insufficient_privilege';
  end if;
  select * into s from public.sales where id = p_sale for update;
  if not found then raise exception 'Unknown sale' using errcode = 'no_data_found'; end if;
  if s.status <> 'recorded' then raise exception 'This sale is already reversed' using errcode = 'check_violation'; end if;

  perform set_config('atg.internal', 'on', true);
  for l in select * from public.sale_lines where sale_id = p_sale order by sort_order loop
    insert into public.stock_movements (product_id, location_id, type, qty, unit_cost, source_type, source_id, note)
    values (l.product_id, loc, 'return', l.qty, l.unit_cost, 'sale', p_sale, s.reference || ' reversed');
  end loop;
  update public.sales set status = 'reversed', reversed_at = now() where id = p_sale;
  perform set_config('atg.internal', '', true);
end;
$$;

-- ---------------------------------------------------------------------------
-- Adjustments: one product, one reason
-- ---------------------------------------------------------------------------

create table public.stock_adjustments (
  id          uuid primary key default gen_random_uuid(),
  product_id  uuid not null references public.products (id) on delete restrict,
  reason_id   uuid not null references public.adjustment_reasons (id) on delete restrict,
  qty         integer not null check (qty <> 0), -- signed: negative takes stock out
  unit_cost   numeric(14, 4) not null default 0,
  adjusted_on date not null default current_date,
  note        text check (length(note) <= 500),
  created_at  timestamptz not null default now(),
  created_by  uuid references auth.users (id) default auth.uid()
);
create index stock_adjustments_product_idx on public.stock_adjustments (product_id, created_at desc);

create trigger stock_adjustments_guard before insert or update or delete on public.stock_adjustments
  for each row execute function public.sales_guard();

-- p_qty is always positive; the reason says whether stock goes in or out.
create or replace function public.record_adjustment(p_product uuid, p_reason uuid, p_qty integer, p_on date default current_date, p_note text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  loc uuid := (select id from public.locations where is_default);
  rsn record;
  have integer;
  signed integer;
  cost numeric;
  aid uuid := gen_random_uuid();
begin
  if not private.has_role(array['owner', 'manager']::public.app_role[]) then
    raise exception 'Your account isn''t allowed to adjust stock' using errcode = 'insufficient_privilege';
  end if;
  if p_qty is null or p_qty <= 0 then raise exception 'Enter a quantity of 1 or more' using errcode = 'check_violation'; end if;
  select * into rsn from public.adjustment_reasons where id = p_reason;
  if not found then raise exception 'Pick a reason' using errcode = 'check_violation'; end if;
  if not exists (select 1 from public.products where id = p_product) then
    raise exception 'Pick a product' using errcode = 'check_violation';
  end if;

  signed := case rsn.direction when 'out' then -p_qty else p_qty end;
  if signed < 0 then
    select on_hand into have from public.stock_levels where product_id = p_product and location_id = loc;
    if coalesce(have, 0) < p_qty then
      raise exception 'Not enough stock of %: % on hand', private.product_label(p_product), coalesce(have, 0)
        using errcode = 'check_violation';
    end if;
  end if;

  perform set_config('atg.internal', 'on', true);
  insert into public.stock_movements (product_id, location_id, type, qty, unit_cost, source_type, source_id, occurred_on, note)
  values (p_product, loc, case when signed < 0 then 'write_off' else 'adjustment' end::public.movement_type, signed,
          case when signed > 0 then private.stock_in_cost(p_product, loc) else 0 end,
          'manual', aid, coalesce(p_on, current_date), rsn.name || coalesce(': ' || nullif(btrim(p_note), ''), ''))
  returning unit_cost into cost;
  insert into public.stock_adjustments (id, product_id, reason_id, qty, unit_cost, adjusted_on, note)
  values (aid, p_product, p_reason, signed, cost, coalesce(p_on, current_date), nullif(btrim(coalesce(p_note, '')), ''));
  perform set_config('atg.internal', '', true);
  return aid;
end;
$$;

-- ---------------------------------------------------------------------------
-- Stock takes: everything, or one category (with its sub-categories). One open at a time.
-- ---------------------------------------------------------------------------

create type public.count_status as enum ('open', 'posted', 'cancelled');
create sequence public.count_no_seq start 1;

create table public.stock_counts (
  id          uuid primary key default gen_random_uuid(),
  reference   text not null unique default ('CNT-' || lpad(nextval('public.count_no_seq')::text, 4, '0')),
  category_id uuid references public.categories (id) on delete set null, -- null: everything
  scope_label text not null default 'All products',
  status      public.count_status not null default 'open',
  counted_on  date,
  note        text check (length(note) <= 500),
  started_at  timestamptz not null default now(),
  closed_at   timestamptz,
  created_by  uuid references auth.users (id) default auth.uid()
);
create unique index stock_counts_one_open on public.stock_counts ((true)) where status = 'open';

create table public.stock_count_lines (
  id         uuid primary key default gen_random_uuid(),
  count_id   uuid not null references public.stock_counts (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete restrict,
  expected   integer not null default 0, -- system quantity: at start, then at posting
  counted    integer check (counted >= 0),
  unique (count_id, product_id)
);

-- Counts are typed in while open; everything else goes through the functions.
create or replace function public.stock_count_lines_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if coalesce(current_setting('atg.internal', true), '') = 'on' then return coalesce(new, old); end if;
  if tg_op <> 'UPDATE' or new.count_id <> old.count_id or new.product_id <> old.product_id or new.expected <> old.expected then
    raise exception 'Only the counted quantity can be changed' using errcode = 'check_violation';
  end if;
  if (select status from public.stock_counts where id = new.count_id) <> 'open' then
    raise exception 'This stock take is closed' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
create trigger stock_count_lines_guard before insert or update or delete on public.stock_count_lines
  for each row execute function public.stock_count_lines_guard();
create trigger stock_counts_guard before insert or update or delete on public.stock_counts
  for each row execute function public.sales_guard();

create or replace function public.start_stock_count(p_category uuid default null, p_note text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  loc uuid := (select id from public.locations where is_default);
  cid uuid;
  label text := 'All products';
begin
  if not private.has_role(array['owner', 'manager']::public.app_role[]) then
    raise exception 'Your account isn''t allowed to start stock takes' using errcode = 'insufficient_privilege';
  end if;
  if exists (select 1 from public.stock_counts where status = 'open') then
    raise exception 'Finish or cancel the open stock take first' using errcode = 'unique_violation';
  end if;
  if p_category is not null then
    select path into label from public.category_tree where id = p_category;
    if label is null then raise exception 'Unknown category' using errcode = 'check_violation'; end if;
  end if;

  perform set_config('atg.internal', 'on', true);
  insert into public.stock_counts (category_id, scope_label, note)
  values (p_category, label, nullif(btrim(coalesce(p_note, '')), ''))
  returning id into cid;
  insert into public.stock_count_lines (count_id, product_id, expected)
  select cid, p.id, coalesce(sl.on_hand, 0)
  from public.products p
  left join public.stock_levels sl on sl.product_id = p.id and sl.location_id = loc
  where p.status = 'active'
    and (p_category is null or exists (
      select 1 from public.category_tree t where t.id = p.category_id and (t.id = p_category or p_category = any (t.ancestor_ids))));
  if not found then
    raise exception 'There are no active products to count here' using errcode = 'check_violation';
  end if;
  perform set_config('atg.internal', '', true);
  return cid;
end;
$$;

-- Posts the differences between what was counted and what the system has now. Lines left blank are skipped.
create or replace function public.post_stock_count(p_count uuid, p_on date default current_date)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  loc uuid := (select id from public.locations where is_default);
  c record;
  l record;
  have integer;
  diff integer;
  n integer := 0;
begin
  if not private.has_role(array['owner', 'manager']::public.app_role[]) then
    raise exception 'Your account isn''t allowed to post stock takes' using errcode = 'insufficient_privilege';
  end if;
  select * into c from public.stock_counts where id = p_count for update;
  if not found then raise exception 'Unknown stock take' using errcode = 'no_data_found'; end if;
  if c.status <> 'open' then raise exception 'This stock take is closed' using errcode = 'check_violation'; end if;
  if not exists (select 1 from public.stock_count_lines where count_id = p_count and counted is not null) then
    raise exception 'Enter at least one count first' using errcode = 'check_violation';
  end if;

  perform set_config('atg.internal', 'on', true);
  for l in select * from public.stock_count_lines where count_id = p_count and counted is not null loop
    select coalesce(on_hand, 0) into have from public.stock_levels where product_id = l.product_id and location_id = loc;
    have := coalesce(have, 0);
    diff := l.counted - have;
    if diff <> 0 then
      insert into public.stock_movements (product_id, location_id, type, qty, unit_cost, source_type, source_id, occurred_on, note)
      values (l.product_id, loc, 'count_correction', diff,
              case when diff > 0 then private.stock_in_cost(l.product_id, loc) else 0 end,
              'count', p_count, coalesce(p_on, current_date), c.reference);
      n := n + 1;
    end if;
    update public.stock_count_lines set expected = have where id = l.id;
  end loop;
  update public.stock_counts set status = 'posted', counted_on = coalesce(p_on, current_date), closed_at = now() where id = p_count;
  perform set_config('atg.internal', '', true);
  return n;
end;
$$;

create or replace function public.cancel_stock_count(p_count uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.has_role(array['owner', 'manager']::public.app_role[]) then
    raise exception 'Your account isn''t allowed to cancel stock takes' using errcode = 'insufficient_privilege';
  end if;
  perform set_config('atg.internal', 'on', true);
  update public.stock_counts set status = 'cancelled', closed_at = now() where id = p_count and status = 'open';
  if not found then raise exception 'Only an open stock take can be cancelled' using errcode = 'check_violation'; end if;
  perform set_config('atg.internal', '', true);
end;
$$;

-- ---------------------------------------------------------------------------
-- Views
-- ---------------------------------------------------------------------------

create view public.sale_list
with (security_invoker = true) as
select s.id, s.reference, s.sold_on, s.status, s.note, s.created_at,
       s.channel_id, ch.name as channel_name,
       s.customer_id, cu.name as customer_name,
       s.document_id, d.number as document_number,
       coalesce(t.item_count, 0)::integer as item_count,
       coalesce(t.total, 0) as total,
       coalesce(t.cost, 0) as cost,
       coalesce(t.total, 0) - coalesce(t.cost, 0) as profit
from public.sales s
left join public.sales_channels ch on ch.id = s.channel_id
left join public.customers cu on cu.id = s.customer_id
left join public.documents d on d.id = s.document_id
left join lateral (
  select sum(l.qty) as item_count, sum(l.line_total) as total, round(sum(l.qty * l.unit_cost), 2) as cost
  from public.sale_lines l where l.sale_id = s.id
) t on true;

create view public.adjustment_list
with (security_invoker = true) as
select a.id, a.adjusted_on, a.qty, a.unit_cost, round(a.qty * a.unit_cost, 2) as value, a.note, a.created_at,
       a.product_id, p.name as product_name, p.sku,
       a.reason_id, r.name as reason_name, r.direction
from public.stock_adjustments a
join public.products p on p.id = a.product_id
join public.adjustment_reasons r on r.id = a.reason_id;

create view public.low_stock
with (security_invoker = true) as
select p.id as product_id, p.name, p.sku, p.reorder_level, p.category_id,
       coalesce(sum(sl.on_hand), 0)::integer as on_hand,
       max(sl.last_unit_cost) as last_unit_cost
from public.products p
left join public.stock_levels sl on sl.product_id = p.id
where p.status = 'active'
group by p.id
having coalesce(sum(sl.on_hand), 0) <= p.reorder_level;

-- ---------------------------------------------------------------------------
-- Audit, permissions
-- ---------------------------------------------------------------------------

create trigger audit_sales_channels after insert or update or delete on public.sales_channels
  for each row execute function public.audit_row('id');
create trigger audit_adjustment_reasons after insert or update or delete on public.adjustment_reasons
  for each row execute function public.audit_row('id');
create trigger audit_sales after insert or update or delete on public.sales
  for each row execute function public.audit_row('id');
create trigger audit_stock_adjustments after insert or update or delete on public.stock_adjustments
  for each row execute function public.audit_row('id');
create trigger audit_stock_counts after insert or update or delete on public.stock_counts
  for each row execute function public.audit_row('id');

do $$
declare
  t text;
begin
  -- Editable lists.
  foreach t in array array['sales_channels', 'adjustment_reasons'] loop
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
  -- Written only through the functions.
  foreach t in array array['sales', 'sale_lines', 'stock_adjustments', 'stock_counts'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('revoke insert, update, delete, truncate on public.%I from authenticated', t);
    execute format('create policy "%s: signed-in read" on public.%I for select to authenticated using (true)', t, t);
  end loop;
end $$;

-- Count lines: read, and editors type in counts.
alter table public.stock_count_lines enable row level security;
revoke all on public.stock_count_lines from anon;
revoke insert, delete, truncate on public.stock_count_lines from authenticated;
create policy "stock_count_lines: signed-in read" on public.stock_count_lines for select to authenticated using (true);
create policy "stock_count_lines: editors update" on public.stock_count_lines for update to authenticated
  using ((select private.has_role(array['owner', 'manager']::public.app_role[])))
  with check ((select private.has_role(array['owner', 'manager']::public.app_role[])));

revoke all on public.sale_list, public.adjustment_list, public.low_stock from anon;
revoke all on sequence public.sale_no_seq, public.count_no_seq from anon, authenticated;

revoke execute on function public.sales_guard() from public, anon, authenticated;
revoke execute on function public.stock_count_lines_guard() from public, anon, authenticated;
revoke execute on function private.stock_in_cost(uuid, uuid) from public, anon, authenticated;
revoke execute on function private.product_label(uuid) from public, anon, authenticated;
revoke execute on function public.record_sale(jsonb) from public, anon;
revoke execute on function public.reverse_sale(uuid) from public, anon;
revoke execute on function public.record_adjustment(uuid, uuid, integer, date, text) from public, anon;
revoke execute on function public.start_stock_count(uuid, text) from public, anon;
revoke execute on function public.post_stock_count(uuid, date) from public, anon;
revoke execute on function public.cancel_stock_count(uuid) from public, anon;
grant execute on function public.record_sale(jsonb) to authenticated;
grant execute on function public.reverse_sale(uuid) to authenticated;
grant execute on function public.record_adjustment(uuid, uuid, integer, date, text) to authenticated;
grant execute on function public.start_stock_count(uuid, text) to authenticated;
grant execute on function public.post_stock_count(uuid, date) to authenticated;
grant execute on function public.cancel_stock_count(uuid) to authenticated;
