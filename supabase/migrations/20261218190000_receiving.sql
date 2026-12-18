-- Phase 2: receiving stock and landed cost.
-- Shipments (one supplier invoice), their lines and customs bill; the append-only stock movement ledger;
-- stock levels with weighted average cost kept by the database; opening stock.
-- Costing lives here, in one place, so the preview and the received figures can never disagree.

create type public.shipment_status as enum ('ordered', 'received');
create type public.movement_type as enum (
  'opening', 'receipt', 'receipt_reversal', 'sale', 'return', 'adjustment', 'write_off', 'count_correction'
);

-- ---------------------------------------------------------------------------
-- Locations: one today
-- ---------------------------------------------------------------------------

create table public.locations (
  id         uuid primary key default gen_random_uuid(),
  name       text not null unique check (length(btrim(name)) between 1 and 80),
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index locations_one_default on public.locations (is_default) where is_default;
insert into public.locations (name, is_default) values ('Main store', true);

-- ---------------------------------------------------------------------------
-- Shipments and lines
-- ---------------------------------------------------------------------------

create sequence public.shipment_ref_seq start 1;

create table public.shipments (
  id                uuid primary key default gen_random_uuid(),
  reference         text not null unique default ('SHP-' || lpad(nextval('public.shipment_ref_seq')::text, 4, '0')),
  supplier_id       uuid not null references public.suppliers (id) on delete restrict,
  -- Copied from the partner when the shipment is made, so later partner edits don't change history.
  is_import         boolean not null,
  sacu              boolean not null default false,
  currency          char(3) not null check (currency ~ '^[A-Z]{3}$'),
  invoice_no        text check (length(invoice_no) <= 64),
  invoice_date      date,
  -- What you paid in Rand for the whole invoice. Needed when the invoice isn't in Rand.
  rand_paid         numeric(14, 2) check (rand_paid > 0),
  -- The customs bill. Null until it arrives; enter 0 if nothing was charged.
  customs_entry_no  text check (length(customs_entry_no) <= 64),
  duty_billed       numeric(14, 2) check (duty_billed >= 0),
  import_vat_billed numeric(14, 2) check (import_vat_billed >= 0),
  other_charges     numeric(14, 2) not null default 0 check (other_charges >= 0),
  notes             text check (length(notes) <= 2000),
  status            public.shipment_status not null default 'ordered',
  -- Filled in when received.
  fx_rate           numeric(18, 8),
  vat_in_cost       boolean,
  received_on       date,
  received_at       timestamptz,
  received_by       uuid references auth.users (id),
  created_at        timestamptz not null default now(),
  created_by        uuid references auth.users (id) default auth.uid(),
  updated_at        timestamptz not null default now()
);
alter sequence public.shipment_ref_seq owned by public.shipments.reference;
create index shipments_supplier_idx on public.shipments (supplier_id);
create index shipments_status_idx on public.shipments (status, created_at desc);

create table public.shipment_lines (
  id                uuid primary key default gen_random_uuid(),
  shipment_id       uuid not null references public.shipments (id) on delete cascade,
  product_id        uuid not null references public.products (id) on delete restrict,
  qty               integer not null check (qty > 0),
  -- In the invoice currency.
  unit_price        numeric(14, 4) not null check (unit_price >= 0),
  duty_pct          numeric(6, 2) not null default 0 check (duty_pct >= 0 and duty_pct <= 100),
  -- Filled in when received.
  customs_value_zar numeric(14, 2),
  duty_zar          numeric(14, 2),
  import_vat_zar    numeric(14, 2),
  charges_zar       numeric(14, 2),
  landed_total_zar  numeric(14, 2),
  landed_unit_cost  numeric(14, 4),
  created_at        timestamptz not null default now(),
  created_by        uuid references auth.users (id) default auth.uid(),
  updated_at        timestamptz not null default now()
);
create index shipment_lines_shipment_idx on public.shipment_lines (shipment_id);
create index shipment_lines_product_idx on public.shipment_lines (product_id);

create trigger shipments_updated_at before update on public.shipments
  for each row execute function public.set_updated_at();
create trigger shipment_lines_updated_at before update on public.shipment_lines
  for each row execute function public.set_updated_at();

-- New shipments copy the partner's type, customs union flag and currency.
create or replace function public.shipments_before_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  s record;
begin
  select kind, sacu, currency into s from public.suppliers where id = new.supplier_id;
  if not found then
    raise exception 'Unknown stock partner' using errcode = 'foreign_key_violation';
  end if;
  new.is_import := s.kind = 'import';
  new.sacu := s.sacu;
  new.currency := s.currency;
  new.status := 'ordered';
  return new;
end;
$$;
create trigger shipments_before_insert before insert on public.shipments
  for each row execute function public.shipments_before_insert();

-- Only the receive and reverse functions change status or costed figures, and a received shipment is locked.
create or replace function public.shipments_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  internal boolean := coalesce(current_setting('atg.internal', true), '') = 'on';
begin
  if tg_op = 'DELETE' then
    if old.status = 'received' then
      raise exception 'Received shipments can''t be deleted. Reverse it first.' using errcode = 'check_violation';
    end if;
    return old;
  end if;
  if internal then return new; end if;
  if new.status is distinct from old.status or new.fx_rate is distinct from old.fx_rate
     or new.received_at is distinct from old.received_at or new.vat_in_cost is distinct from old.vat_in_cost then
    raise exception 'Use Receive or Reverse to change a shipment''s status' using errcode = 'check_violation';
  end if;
  if old.status = 'received' and (to_jsonb(new) - 'notes' - 'updated_at') <> (to_jsonb(old) - 'notes' - 'updated_at') then
    raise exception 'This shipment has been received. Reverse it to make changes.' using errcode = 'check_violation';
  end if;
  if new.supplier_id is distinct from old.supplier_id or new.currency is distinct from old.currency
     or new.is_import is distinct from old.is_import or new.sacu is distinct from old.sacu then
    raise exception 'A shipment''s stock partner can''t be changed. Delete it and start again.' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
create trigger shipments_guard before update or delete on public.shipments
  for each row execute function public.shipments_guard();

create or replace function public.shipment_lines_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  st public.shipment_status;
  internal boolean := coalesce(current_setting('atg.internal', true), '') = 'on';
begin
  select status into st from public.shipments where id = coalesce(new.shipment_id, old.shipment_id);
  if st = 'received' and not internal then
    raise exception 'This shipment has been received. Reverse it to make changes.' using errcode = 'check_violation';
  end if;
  if tg_op = 'UPDATE' and new.shipment_id is distinct from old.shipment_id then
    raise exception 'Lines can''t move between shipments' using errcode = 'check_violation';
  end if;
  if tg_op <> 'DELETE' and not internal then
    new.customs_value_zar := null; new.duty_zar := null; new.import_vat_zar := null;
    new.charges_zar := null; new.landed_total_zar := null; new.landed_unit_cost := null;
  end if;
  return coalesce(new, old);
end;
$$;
create trigger shipment_lines_guard before insert or update or delete on public.shipment_lines
  for each row execute function public.shipment_lines_guard();

-- ---------------------------------------------------------------------------
-- Stock ledger and levels
-- ---------------------------------------------------------------------------

create table public.stock_movements (
  id          bigint generated always as identity primary key,
  product_id  uuid not null references public.products (id) on delete restrict,
  location_id uuid not null references public.locations (id) on delete restrict,
  type        public.movement_type not null,
  qty         integer not null check (qty <> 0),
  unit_cost   numeric(14, 4) not null check (unit_cost >= 0),
  source_type text check (source_type in ('shipment', 'opening', 'sale', 'count', 'manual')),
  source_id   uuid,
  note        text check (length(note) <= 500),
  occurred_on date not null default current_date,
  created_at  timestamptz not null default now(),
  created_by  uuid references auth.users (id) default auth.uid()
);
create index stock_movements_product_idx on public.stock_movements (product_id, id desc);
create index stock_movements_source_idx on public.stock_movements (source_type, source_id);

create table public.stock_levels (
  product_id     uuid not null references public.products (id) on delete restrict,
  location_id    uuid not null references public.locations (id) on delete restrict,
  on_hand        integer not null default 0 check (on_hand >= 0),
  -- Stock value at cost. Kept as a total (not an average) so a reversal restores it exactly.
  total_value    numeric(16, 4) not null default 0 check (total_value >= 0),
  avg_cost       numeric(14, 4) generated always as (case when on_hand > 0 then round(total_value / on_hand, 4) else 0 end) stored,
  -- Cost of the most recent stock in, kept when stock runs out so prices can still be worked out.
  last_unit_cost numeric(14, 4),
  updated_at     timestamptz not null default now(),
  primary key (product_id, location_id)
);

-- Keeps stock_levels in step with every movement, in the same transaction (weighted average cost).
-- Stock in adds qty x its cost to the stock value. Stock out (sales, write-offs, negative adjustments) leaves at the
-- current average cost, which is written onto the movement. A receipt reversal takes out exactly what came in.
-- Stock can't go below zero.
create or replace function public.apply_stock_movement()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  lvl record;
  new_qty integer;
  new_value numeric;
begin
  insert into public.stock_levels (product_id, location_id) values (new.product_id, new.location_id)
  on conflict do nothing;
  select on_hand, total_value, avg_cost into lvl from public.stock_levels
  where product_id = new.product_id and location_id = new.location_id for update;

  new_qty := lvl.on_hand + new.qty;
  if new_qty < 0 then
    raise exception 'Not enough stock: % on hand, % needed', lvl.on_hand, -new.qty using errcode = 'check_violation';
  end if;

  if new.qty < 0 and new.type <> 'receipt_reversal' then
    new.unit_cost := lvl.avg_cost;
  end if;
  new_value := case when new_qty = 0 then 0 else greatest(lvl.total_value + new.qty * new.unit_cost, 0) end;

  update public.stock_levels set
    on_hand = new_qty,
    total_value = new_value,
    last_unit_cost = case when new.type in ('opening', 'receipt') then new.unit_cost else last_unit_cost end,
    updated_at = now()
  where product_id = new.product_id and location_id = new.location_id;
  return new;
end;
$$;
create trigger stock_movements_apply before insert on public.stock_movements
  for each row execute function public.apply_stock_movement();

create or replace function public.stock_movements_append_only()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Stock movements can''t be changed or deleted. Record a correcting movement instead.'
    using errcode = 'check_violation';
end;
$$;
create trigger stock_movements_append_only before update or delete on public.stock_movements
  for each row execute function public.stock_movements_append_only();

-- ---------------------------------------------------------------------------
-- Money helper: split a total into cents across weights so the parts add up exactly
-- (largest remainder, ties to the larger weight then the earlier line). Same rule as packages/core allocate().
-- ---------------------------------------------------------------------------

create or replace function public.allocate_cents(total numeric, weights numeric[])
returns numeric[]
language plpgsql
immutable
set search_path = ''
as $$
declare
  n int := coalesce(array_length(weights, 1), 0);
  w numeric[];
  s numeric := 0;
  total_cents numeric := round(total, 2) * 100;
  raw numeric;
  floors numeric[] := '{}';
  rem int;
  r record;
  i int;
begin
  if n = 0 then return '{}'; end if;
  w := array(select greatest(coalesce(x, 0), 0) from unnest(weights) as x);
  for i in 1..n loop s := s + w[i]; end loop;
  if s = 0 then
    w := array_fill(1::numeric, array[n]);
    s := n;
  end if;
  for i in 1..n loop
    floors := floors || floor(total_cents * w[i] / s);
  end loop;
  rem := (total_cents - (select sum(f) from unnest(floors) f))::int;
  for r in
    select ord, (total_cents * w[ord] / s) - floor(total_cents * w[ord] / s) as frac, w[ord] as wt
    from generate_series(1, n) as ord
    order by frac desc, wt desc, ord
  loop
    exit when rem <= 0;
    floors[r.ord] := floors[r.ord] + 1;
    rem := rem - 1;
  end loop;
  -- More cents left than lines can only happen with a negative remainder guard; not reachable for totals >= 0.
  return array(select f / 100 from unnest(floors) f);
end;
$$;

-- ---------------------------------------------------------------------------
-- Costing: landed cost per line for a shipment, from its current figures.
-- Customs value: each line's share of the Rand paid (or qty × price for Rand invoices).
-- Duty: the billed total split by each line's estimate (customs value × duty %), by value if all rates are 0.
-- Import VAT: billed total split by each line's estimate, 15% × (customs value × 1.10 + duty); no 10% for SACU.
-- Other charges: split by value. Import VAT counts as cost while not VAT-registered.
-- Missing customs figures fall back to the estimate, so the preview works before the bill arrives.
-- ---------------------------------------------------------------------------

create or replace function public.shipment_costing(p_shipment_id uuid)
returns table (
  line_id uuid, product_id uuid, qty integer, unit_price numeric, duty_pct numeric,
  fx_rate numeric, customs_value numeric, duty_estimate numeric, duty numeric,
  import_vat_estimate numeric, import_vat numeric, charges numeric,
  landed_total numeric, landed_unit_cost numeric, vat_in_cost boolean
)
language plpgsql
stable
set search_path = ''
as $$
declare
  sh record;
  ids uuid[]; prods uuid[]; qtys integer[]; prices numeric[]; rates numeric[];
  foreign_vals numeric[]; foreign_total numeric := 0;
  cv numeric[]; d_est numeric[]; d numeric[]; v_est numeric[]; v numeric[]; ch numeric[];
  fx numeric;
  uplift numeric;
  vat_cost boolean;
  n int;
  i int;
begin
  select * into sh from public.shipments where id = p_shipment_id;
  if not found then return; end if;

  select array_agg(l.id order by l.created_at, l.id), array_agg(l.product_id order by l.created_at, l.id),
         array_agg(l.qty order by l.created_at, l.id), array_agg(l.unit_price order by l.created_at, l.id),
         array_agg(l.duty_pct order by l.created_at, l.id)
    into ids, prods, qtys, prices, rates
  from public.shipment_lines l where l.shipment_id = p_shipment_id;
  n := coalesce(array_length(ids, 1), 0);
  if n = 0 then return; end if;

  foreign_vals := array(select qtys[k] * prices[k] from generate_series(1, n) k);
  for i in 1..n loop foreign_total := foreign_total + foreign_vals[i]; end loop;

  if sh.currency = 'ZAR' then
    fx := 1;
    cv := array(select round(f, 2) from unnest(foreign_vals) f);
    if sh.rand_paid is not null then cv := public.allocate_cents(sh.rand_paid, foreign_vals); end if;
  elsif sh.rand_paid is not null and foreign_total > 0 then
    fx := sh.rand_paid / foreign_total;
    cv := public.allocate_cents(sh.rand_paid, foreign_vals);
  else
    fx := null;  -- can't cost without the Rand amount
    cv := array_fill(0::numeric, array[n]);
  end if;

  uplift := case when sh.sacu then 0 else 0.10 end;
  select not coalesce((select vat_registered from public.current_business_settings), false) into vat_cost;

  if sh.is_import then
    d_est := array(select round(cv[k] * rates[k] / 100, 2) from generate_series(1, n) k);
    d := public.allocate_cents(
      coalesce(sh.duty_billed, (select sum(x) from unnest(d_est) x)),
      case when (select sum(x) from unnest(d_est) x) = 0 then cv else d_est end);
    v_est := array(select round(0.15 * (cv[k] * (1 + uplift) + d[k]), 2) from generate_series(1, n) k);
    v := public.allocate_cents(coalesce(sh.import_vat_billed, (select sum(x) from unnest(v_est) x)), v_est);
  else
    d_est := array_fill(0::numeric, array[n]); d := d_est; v_est := d_est; v := d_est;
  end if;
  ch := public.allocate_cents(sh.other_charges, cv);

  for i in 1..n loop
    line_id := ids[i]; product_id := prods[i]; qty := qtys[i]; unit_price := prices[i]; duty_pct := rates[i];
    fx_rate := fx; customs_value := cv[i]; duty_estimate := d_est[i]; duty := d[i];
    import_vat_estimate := v_est[i]; import_vat := v[i]; charges := ch[i];
    landed_total := cv[i] + d[i] + case when vat_cost then v[i] else 0 end + ch[i];
    landed_unit_cost := round(landed_total / qtys[i], 4);
    vat_in_cost := vat_cost;
    return next;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Receive: costs the shipment, adds the stock, updates average cost and the partner's last price. All or nothing.
-- ---------------------------------------------------------------------------

create or replace function public.receive_shipment(p_shipment_id uuid, p_received_on date default current_date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  sh record;
  c record;
  loc uuid := (select id from public.locations where is_default);
begin
  if not private.has_role(array['owner', 'manager']::public.app_role[]) then
    raise exception 'Your account isn''t allowed to receive stock' using errcode = 'insufficient_privilege';
  end if;
  select * into sh from public.shipments where id = p_shipment_id for update;
  if not found then raise exception 'Unknown shipment' using errcode = 'no_data_found'; end if;
  if sh.status <> 'ordered' then raise exception 'This shipment has already been received' using errcode = 'check_violation'; end if;
  if not exists (select 1 from public.shipment_lines where shipment_id = p_shipment_id) then
    raise exception 'Add at least one item before receiving' using errcode = 'check_violation';
  end if;
  if sh.currency <> 'ZAR' and sh.rand_paid is null then
    raise exception 'Enter the Rand amount you paid before receiving' using errcode = 'check_violation';
  end if;
  if sh.is_import and (sh.duty_billed is null or sh.import_vat_billed is null) then
    raise exception 'Enter the customs bill (duty and import VAT, 0 if none) before receiving' using errcode = 'check_violation';
  end if;
  if p_received_on is null or p_received_on > current_date + 1 then
    raise exception 'Pick the date the stock arrived' using errcode = 'check_violation';
  end if;

  perform set_config('atg.internal', 'on', true);

  for c in select * from public.shipment_costing(p_shipment_id) loop
    update public.shipment_lines set
      customs_value_zar = c.customs_value, duty_zar = c.duty, import_vat_zar = c.import_vat,
      charges_zar = c.charges, landed_total_zar = c.landed_total, landed_unit_cost = c.landed_unit_cost
    where id = c.line_id;

    insert into public.stock_movements (product_id, location_id, type, qty, unit_cost, source_type, source_id, occurred_on, note)
    values (c.product_id, loc, 'receipt', c.qty, c.landed_unit_cost, 'shipment', p_shipment_id, p_received_on, sh.reference);

    insert into public.supplier_products (supplier_id, product_id, last_unit_price, currency, preferred)
    values (sh.supplier_id, c.product_id, c.unit_price, sh.currency,
            not exists (select 1 from public.supplier_products where product_id = c.product_id))
    on conflict (supplier_id, product_id) do update
      set last_unit_price = excluded.last_unit_price, currency = excluded.currency;

    update public.shipments set fx_rate = c.fx_rate, vat_in_cost = c.vat_in_cost where id = p_shipment_id;
  end loop;

  update public.shipments set status = 'received', received_on = p_received_on, received_at = now(), received_by = auth.uid()
  where id = p_shipment_id;

  perform set_config('atg.internal', '', true);
end;
$$;

-- ---------------------------------------------------------------------------
-- Reverse: takes the shipment's stock back out at the cost it came in at, restoring the earlier average.
-- Refused if some of that stock has gone.
-- ---------------------------------------------------------------------------

create or replace function public.reverse_shipment(p_shipment_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  sh record;
  l record;
  loc uuid := (select id from public.locations where is_default);
  have integer;
begin
  if not private.has_role(array['owner', 'manager']::public.app_role[]) then
    raise exception 'Your account isn''t allowed to reverse shipments' using errcode = 'insufficient_privilege';
  end if;
  select * into sh from public.shipments where id = p_shipment_id for update;
  if not found then raise exception 'Unknown shipment' using errcode = 'no_data_found'; end if;
  if sh.status <> 'received' then raise exception 'Only received shipments can be reversed' using errcode = 'check_violation'; end if;

  perform set_config('atg.internal', 'on', true);

  for l in select * from public.shipment_lines where shipment_id = p_shipment_id order by created_at, id loop
    select coalesce(on_hand, 0) into have from public.stock_levels where product_id = l.product_id and location_id = loc;
    if coalesce(have, 0) < l.qty then
      raise exception 'Can''t reverse: only % of % from this shipment are still in stock for one of the items', coalesce(have, 0), l.qty
        using errcode = 'check_violation';
    end if;
    insert into public.stock_movements (product_id, location_id, type, qty, unit_cost, source_type, source_id, note)
    values (l.product_id, loc, 'receipt_reversal', -l.qty, l.landed_unit_cost, 'shipment', p_shipment_id, sh.reference || ' reversed');
  end loop;

  update public.shipments set status = 'ordered', fx_rate = null, vat_in_cost = null,
    received_on = null, received_at = null, received_by = null
  where id = p_shipment_id;
  update public.shipment_lines set customs_value_zar = null, duty_zar = null, import_vat_zar = null,
    charges_zar = null, landed_total_zar = null, landed_unit_cost = null
  where shipment_id = p_shipment_id;

  perform set_config('atg.internal', '', true);
end;
$$;

-- ---------------------------------------------------------------------------
-- Opening stock: what's already on the shelf, for products with no stock history yet.
-- p_lines: [{"product_id": "...", "qty": 5, "unit_cost": 120.50}, ...]
-- ---------------------------------------------------------------------------

create or replace function public.record_opening_stock(p_lines jsonb, p_on date default current_date)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  loc uuid := (select id from public.locations where is_default);
  n integer := 0;
begin
  if not private.has_role(array['owner', 'manager']::public.app_role[]) then
    raise exception 'Your account isn''t allowed to load stock' using errcode = 'insufficient_privilege';
  end if;
  for r in select * from jsonb_to_recordset(p_lines) as x(product_id uuid, qty integer, unit_cost numeric) loop
    if r.qty is null or r.qty <= 0 then
      raise exception 'Opening quantities must be more than zero' using errcode = 'check_violation';
    end if;
    if r.unit_cost is null or r.unit_cost < 0 then
      raise exception 'Enter a cost for every item' using errcode = 'check_violation';
    end if;
    if exists (select 1 from public.stock_movements where product_id = r.product_id) then
      raise exception 'One of these products already has stock history, so opening stock can''t be set for it'
        using errcode = 'check_violation';
    end if;
    insert into public.stock_movements (product_id, location_id, type, qty, unit_cost, source_type, occurred_on, note)
    values (r.product_id, loc, 'opening', r.qty, round(r.unit_cost, 4), 'opening', p_on, 'Opening stock');
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- ---------------------------------------------------------------------------
-- Views for screens
-- ---------------------------------------------------------------------------

create view public.shipment_list
with (security_invoker = true) as
select s.id, s.reference, s.status, s.supplier_id, sp.name as supplier_name, s.is_import, s.currency,
       s.invoice_no, s.invoice_date, s.rand_paid, s.duty_billed, s.import_vat_billed, s.other_charges,
       s.received_on, s.created_at,
       coalesce(t.line_count, 0) as line_count, coalesce(t.unit_count, 0) as unit_count,
       coalesce(t.foreign_total, 0) as foreign_total, t.landed_total
from public.shipments s
join public.suppliers sp on sp.id = s.supplier_id
left join lateral (
  select count(*) as line_count, sum(l.qty) as unit_count, sum(l.qty * l.unit_price) as foreign_total,
         sum(l.landed_total_zar) as landed_total
  from public.shipment_lines l where l.shipment_id = s.id
) t on true;

create view public.product_stock
with (security_invoker = true) as
select p.id as product_id,
       coalesce(sum(sl.on_hand), 0)::integer as on_hand,
       case when coalesce(sum(sl.on_hand), 0) > 0 then round(sum(sl.total_value) / sum(sl.on_hand), 4) else 0 end as avg_cost,
       round(coalesce(sum(sl.total_value), 0), 2) as stock_value,
       max(sl.last_unit_cost) as last_unit_cost,
       exists (select 1 from public.stock_movements m where m.product_id = p.id) as has_history
from public.products p
left join public.stock_levels sl on sl.product_id = p.id
group by p.id;

-- ---------------------------------------------------------------------------
-- Audit, permissions
-- ---------------------------------------------------------------------------

create trigger audit_shipments after insert or update or delete on public.shipments
  for each row execute function public.audit_row('id');
create trigger audit_shipment_lines after insert or update or delete on public.shipment_lines
  for each row execute function public.audit_row('id');

do $$
declare
  t text;
begin
  foreach t in array array['shipments', 'shipment_lines'] loop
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
  -- Ledger, levels and locations: read only from the app. Writes go through the functions above.
  foreach t in array array['stock_movements', 'stock_levels', 'locations'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('revoke insert, update, delete, truncate on public.%I from authenticated', t);
    execute format('create policy "%s: signed-in read" on public.%I for select to authenticated using (true)', t, t);
  end loop;
end $$;

revoke all on public.shipment_list, public.product_stock from anon;
revoke all on sequence public.shipment_ref_seq from anon;
grant usage on sequence public.shipment_ref_seq to authenticated;

revoke execute on function public.shipments_before_insert() from public, anon, authenticated;
revoke execute on function public.shipments_guard() from public, anon, authenticated;
revoke execute on function public.shipment_lines_guard() from public, anon, authenticated;
revoke execute on function public.apply_stock_movement() from public, anon, authenticated;
revoke execute on function public.stock_movements_append_only() from public, anon, authenticated;
revoke execute on function public.allocate_cents(numeric, numeric[]) from public, anon;
revoke execute on function public.shipment_costing(uuid) from public, anon;
revoke execute on function public.receive_shipment(uuid, date) from public, anon;
revoke execute on function public.reverse_shipment(uuid) from public, anon;
revoke execute on function public.record_opening_stock(jsonb, date) from public, anon;
grant execute on function public.allocate_cents(numeric, numeric[]) to authenticated;
grant execute on function public.shipment_costing(uuid) to authenticated;
grant execute on function public.receive_shipment(uuid, date) to authenticated;
grant execute on function public.reverse_shipment(uuid) to authenticated;
grant execute on function public.record_opening_stock(jsonb, date) to authenticated;
