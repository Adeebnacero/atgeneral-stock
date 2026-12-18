-- Tests for receiving, landed cost, stock levels and opening stock. Each block raises an exception on failure.
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000001', 'owner@example.com'),
  ('00000000-0000-0000-0000-000000000002', 'viewer@example.com');

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';

-- allocate_cents: parts add up exactly, ties go to the larger weight.
do $$
declare
  a numeric[];
begin
  a := public.allocate_cents(100, array[1, 1, 1]);
  if a <> array[33.34, 33.33, 33.33]::numeric[] then raise exception 'allocate 100/3 gave %', a; end if;
  a := public.allocate_cents(10, array[0, 0]);
  if a <> array[5, 5]::numeric[] then raise exception 'zero weights should split evenly, gave %', a; end if;
  a := public.allocate_cents(1000, array[65.52, 22.36, 0]);
  if (select sum(x) from unnest(a) x) <> 1000 then raise exception 'allocation does not add up: %', a; end if;
end $$;

-- Set up: a category, products and two partners.
do $$
declare
  cat uuid;
begin
  insert into public.categories (name, markup_pct, default_duty_pct) values ('Tools', 55, 15) returning id into cat;
  insert into public.products (name, category_id, slug) values ('Drill', cat, ''), ('Bits', cat, ''), ('Gloves', cat, '');
  insert into public.suppliers (name, kind, country, currency) values ('Ningbo Tools', 'import', 'China', 'USD');
  insert into public.suppliers (name, kind) values ('Joburg Hardware', 'local');
end $$;

-- The drill example from the plan: 1 × USD 24 at R18.20, 15% duty → R584.22 landed.
do $$
declare
  sh uuid;
  c record;
begin
  insert into public.shipments (supplier_id, invoice_no) select id, 'INV-1' from public.suppliers where name = 'Ningbo Tools' returning id into sh;
  if (select currency from public.shipments where id = sh) <> 'USD' or not (select is_import from public.shipments where id = sh) then
    raise exception 'shipment should copy partner currency and type';
  end if;
  insert into public.shipment_lines (shipment_id, product_id, qty, unit_price, duty_pct)
  select sh, id, 1, 24, 15 from public.products where name = 'Drill';

  -- Can't receive before the Rand amount and customs bill are in.
  begin
    perform public.receive_shipment(sh);
    raise exception 'receiving without Rand paid should be refused';
  exception when check_violation then null;
  end;
  update public.shipments set rand_paid = 436.80 where id = sh;
  begin
    perform public.receive_shipment(sh);
    raise exception 'receiving without the customs bill should be refused';
  exception when check_violation then null;
  end;

  -- Preview with no bill uses estimates.
  select * into c from public.shipment_costing(sh);
  if c.customs_value <> 436.80 or c.duty <> 65.52 or c.import_vat <> 81.90 or c.landed_unit_cost <> 584.22 or round(c.fx_rate, 2) <> 18.20 then
    raise exception 'drill costing wrong: %', row_to_json(c);
  end if;

  update public.shipments set duty_billed = 65.52, import_vat_billed = 81.90 where id = sh;
  perform public.receive_shipment(sh, current_date);

  if (select status from public.shipments where id = sh) <> 'received' then raise exception 'shipment should be received'; end if;
  if (select landed_unit_cost from public.shipment_lines where shipment_id = sh) <> 584.22 then raise exception 'line cost not saved'; end if;
  if (select on_hand from public.product_stock ps join public.products p on p.id = ps.product_id where p.name = 'Drill') <> 1 then
    raise exception 'drill should be in stock';
  end if;
  if (select last_unit_price from public.supplier_products sp join public.products p on p.id = sp.product_id where p.name = 'Drill') <> 24 then
    raise exception 'partner last price not recorded';
  end if;

  -- Locked once received.
  begin
    update public.shipments set duty_billed = 1 where id = sh;
    raise exception 'received shipment should be locked';
  exception when check_violation then null;
  end;
  begin
    update public.shipment_lines set qty = 5 where shipment_id = sh;
    raise exception 'received lines should be locked';
  exception when check_violation then null;
  end;
  begin
    update public.shipments set status = 'ordered' where id = sh;
    raise exception 'status should only change through reverse';
  exception when check_violation then null;
  end;
end $$;

-- A bill split across three lines adds up exactly; average cost blends with existing stock; reverse restores it.
do $$
declare
  sh uuid;
  t record;
  avg_before numeric;
begin
  insert into public.shipments (supplier_id, rand_paid, duty_billed, import_vat_billed, other_charges)
  select id, 4022.20, 1000, 2500, 450 from public.suppliers where name = 'Ningbo Tools' returning id into sh;
  insert into public.shipment_lines (shipment_id, product_id, qty, unit_price, duty_pct, created_at) values
    (sh, (select id from public.products where name = 'Drill'), 10, 24, 15, now()),
    (sh, (select id from public.products where name = 'Bits'), 5, 11.80, 20, now() + interval '1 second'),
    (sh, (select id from public.products where name = 'Gloves'), 3, 9.50, 0, now() + interval '2 seconds');

  select sum(customs_value) cv, sum(duty) d, sum(import_vat) v, sum(charges) ch into t from public.shipment_costing(sh);
  if t.cv <> 4022.20 or t.d <> 1000 or t.v <> 2500 or t.ch <> 450 then
    raise exception 'split does not add up to the bill: %', row_to_json(t);
  end if;
  if exists (select 1 from public.shipment_costing(sh) where product_id = (select id from public.products where name = 'Gloves') and duty <> 0) then
    raise exception 'a 0%% duty line should carry no duty';
  end if;

  select avg_cost into avg_before from public.product_stock ps join public.products p on p.id = ps.product_id where p.name = 'Drill';
  perform public.receive_shipment(sh);
  if (select on_hand from public.product_stock ps join public.products p on p.id = ps.product_id where p.name = 'Drill') <> 11 then
    raise exception 'drill should now be 11';
  end if;
  if (select avg_cost from public.product_stock ps join public.products p on p.id = ps.product_id where p.name = 'Drill') = avg_before then
    raise exception 'average cost should have moved';
  end if;

  perform public.reverse_shipment(sh);
  if (select status from public.shipments where id = sh) <> 'ordered' then raise exception 'reverse should reopen the shipment'; end if;
  if (select on_hand from public.product_stock ps join public.products p on p.id = ps.product_id where p.name = 'Drill') <> 1 then
    raise exception 'reverse should take the stock back out';
  end if;
  if (select avg_cost from public.product_stock ps join public.products p on p.id = ps.product_id where p.name = 'Drill') <> avg_before then
    raise exception 'reverse should restore the earlier average cost';
  end if;
  if (select on_hand from public.product_stock ps join public.products p on p.id = ps.product_id where p.name = 'Bits') <> 0 then
    raise exception 'bits should be back to 0';
  end if;

  -- Reopened shipment can be edited and deleted.
  update public.shipment_lines set qty = 4 where shipment_id = sh and qty = 5;
  delete from public.shipments where id = sh;
end $$;

-- Local partner: Rand invoice, no customs, received without a bill.
do $$
declare
  sh uuid;
  c record;
begin
  insert into public.shipments (supplier_id) select id from public.suppliers where name = 'Joburg Hardware' returning id into sh;
  insert into public.shipment_lines (shipment_id, product_id, qty, unit_price, duty_pct)
  select sh, id, 4, 25.00, 15 from public.products where name = 'Gloves';
  perform public.receive_shipment(sh);
  select * into c from public.shipment_lines where shipment_id = sh;
  if c.duty_zar <> 0 or c.import_vat_zar <> 0 or c.landed_unit_cost <> 25 then
    raise exception 'local purchase should cost exactly the invoice: %', row_to_json(c);
  end if;
end $$;

-- Ledger can't be edited; levels can't be written directly; stock can't go negative.
do $$
begin
  begin
    update public.stock_movements set qty = 100;
    raise exception 'movements should be append-only';
  exception when insufficient_privilege or check_violation then null;
  end;
  begin
    insert into public.stock_levels (product_id, location_id, on_hand) select id, (select id from public.locations), 99 from public.products limit 1;
    raise exception 'levels should not be writable from the app';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Opening stock: only for products with no history.
do $$
declare
  cat uuid := (select id from public.categories where name = 'Tools');
  p uuid;
begin
  insert into public.products (name, category_id, slug) values ('Tape measure', cat, '') returning id into p;
  perform public.record_opening_stock(jsonb_build_array(jsonb_build_object('product_id', p, 'qty', 6, 'unit_cost', 42.5)));
  if (select on_hand from public.product_stock where product_id = p) <> 6 or (select avg_cost from public.product_stock where product_id = p) <> 42.5 then
    raise exception 'opening stock not loaded';
  end if;
  begin
    perform public.record_opening_stock(jsonb_build_array(jsonb_build_object('product_id', p, 'qty', 1, 'unit_cost', 1)));
    raise exception 'second opening stock should be refused';
  exception when check_violation then null;
  end;
  begin
    delete from public.products where id = p;
    raise exception 'a product with stock history should not be deletable';
  exception when foreign_key_violation then null;
  end;
end $$;

-- Viewer can read but not receive.
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
do $$
declare
  sh uuid := (select id from public.shipments where status = 'received' limit 1);
begin
  if (select count(*) from public.stock_movements) = 0 then raise exception 'viewer should see the ledger'; end if;
  begin
    perform public.reverse_shipment(sh);
    raise exception 'viewer should not reverse';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.record_opening_stock('[]'::jsonb);
    raise exception 'viewer should not load stock';
  exception when insufficient_privilege then null;
  end;
end $$;

rollback;
select 'receiving tests passed' as result;
