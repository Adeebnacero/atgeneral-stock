-- Phase 5: report figures, cost and profit hidden from clerks and viewers, nightly stock snapshot.
begin;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000001', 'owner@example.com'),
  ('00000000-0000-0000-0000-000000000004', 'clerk@example.com');
update public.profiles set role = 'clerk' where user_id = '00000000-0000-0000-0000-000000000004';
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';

do $$
declare
  cat uuid; sub uuid; a uuid; b uuid; ch uuid; s1 uuid; s2 uuid; dmg uuid; sup uuid; r record; j jsonb; n integer;
  d date := current_date;
begin
  insert into public.categories (name, markup_pct) values ('Padel', 50) returning id into cat;
  insert into public.categories (name, parent_id) values ('Balls', cat) returning id into sub;
  insert into public.products (name, category_id, slug, reorder_level) values ('Grip socks', cat, '', 2) returning id into a;
  insert into public.products (name, category_id, slug, reorder_level) values ('Balls 3-pack', sub, '', 5) returning id into b;
  insert into public.suppliers (name, kind) values ('Padel Co', 'import') returning id into sup;
  insert into public.supplier_products (supplier_id, product_id, preferred) values (sup, a, true);
  perform public.record_opening_stock(jsonb_build_array(
    jsonb_build_object('product_id', a, 'qty', 10, 'unit_cost', 50),
    jsonb_build_object('product_id', b, 'qty', 6, 'unit_cost', 30)));
  perform public.set_prices(jsonb_build_array(jsonb_build_object('product_id', a, 'price', 99.99)));
  select id into ch from public.sales_channels where name = 'Market';

  s1 := public.record_sale(jsonb_build_object('channel_id', ch, 'lines', jsonb_build_array(
    jsonb_build_object('product_id', a, 'qty', 2, 'unit_price', 100),
    jsonb_build_object('product_id', b, 'qty', 1, 'unit_price', 60))));
  s2 := public.record_sale(jsonb_build_object('lines', jsonb_build_array(
    jsonb_build_object('product_id', a, 'qty', 1, 'unit_price', 100))));
  -- A reversed sale doesn't count.
  perform public.reverse_sale(s2);

  -- Sales by product: revenue, cost, profit, sale count.
  select * into r from public.report_sales(d, d, 'product') where key = a::text;
  if r.sales <> 1 or r.qty <> 2 or r.revenue <> 200 or r.cost <> 100 or r.profit <> 100 then
    raise exception 'sales by product wrong: %', row_to_json(r);
  end if;
  -- By category: path label.
  select * into r from public.report_sales(d, d, 'category') where key = sub::text;
  if r.label <> 'Padel › Balls' or r.revenue <> 60 or r.profit <> 30 then raise exception 'sales by category wrong: %', row_to_json(r); end if;
  -- By channel and by day.
  select * into r from public.report_sales(d, d, 'channel') where key = ch::text;
  if r.label <> 'Market' or r.revenue <> 260 or r.sales <> 1 then raise exception 'sales by channel wrong: %', row_to_json(r); end if;
  select count(*) into n from public.report_sales(d, d, 'day');
  if n <> 1 then raise exception 'one day expected, got %', n; end if;
  -- Outside the range: nothing.
  select count(*) into n from public.report_sales(d - 30, d - 1, 'month');
  if n <> 0 then raise exception 'past range should be empty'; end if;
  begin
    perform public.report_sales(d, d, 'colour');
    raise exception 'unknown grouping should be refused';
  exception when check_violation then null;
  end;

  -- Write-off and the adjustments report.
  select id into dmg from public.adjustment_reasons where name = 'Damaged';
  perform public.record_adjustment(b, dmg, 1, d, 'Split');
  select * into r from public.report_adjustments(d, d);
  if r.qty <> -1 or r.value <> -30 or r.direction <> 'out' or r.reason_name <> 'Damaged' then
    raise exception 'adjustments report wrong: %', row_to_json(r);
  end if;

  -- Stock value: a has 8 at 50 (priced 99.99), b has 4 at 30 (no price).
  select * into r from public.report_stock_value('all');
  if r.units <> 12 or r.value_cost <> 520 or r.value_sell <> 799.92 or r.unpriced_units <> 4 or r.products <> 2 then
    raise exception 'stock value wrong: %', row_to_json(r);
  end if;
  select * into r from public.report_stock_value('partner') where key = sup::text;
  if r.label <> 'Padel Co' or r.units <> 8 then raise exception 'stock by partner wrong: %', row_to_json(r); end if;
  select * into r from public.report_stock_value('partner') where key = '';
  if r.label <> 'No partner' or r.units <> 4 then raise exception 'no-partner bucket wrong: %', row_to_json(r); end if;

  -- Dashboard headline.
  j := public.dashboard_summary(d, d);
  if (j->>'revenue')::numeric <> 260 or (j->>'profit')::numeric <> 130 or (j->>'margin_pct')::numeric <> 50
     or (j->>'sales')::integer <> 1 or (j->>'stock_value_cost')::numeric <> 520 or (j->>'low_stock')::integer <> 1
     or not (j->>'can_see_cost')::boolean then
    raise exception 'dashboard wrong: %', j;
  end if;
end $$;

-- Snapshots: written only by the function (run here as the database owner), read only by owner and managers.
reset role;
do $$
declare
  n integer;
begin
  n := public.take_stock_snapshot();
  if n <> 2 then raise exception 'snapshot should write one row per category, got %', n; end if;
  n := public.take_stock_snapshot();
  if (select count(*) from public.stock_value_snapshots) <> 2 then raise exception 'second run the same day should replace'; end if;
end $$;
set local role authenticated;

do $$
declare
  r record;
begin
  select * into r from public.stock_value_history;
  if r.units <> 12 or r.value_cost <> 520 then raise exception 'history wrong: %', row_to_json(r); end if;
  begin
    perform public.take_stock_snapshot();
    raise exception 'signed-in people should not take snapshots';
  exception when insufficient_privilege then null;
  end;
end $$;

-- A clerk sees sales and stock counts but no cost or profit.
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000004';
do $$
declare
  r record; j jsonb; d date := current_date;
begin
  if public.can_see_cost() then raise exception 'clerk should not see cost'; end if;
  select * into r from public.report_sales(d, d, 'channel') where label = 'Market';
  if r.revenue <> 260 or r.cost is not null or r.profit is not null then raise exception 'clerk sales leak: %', row_to_json(r); end if;
  select * into r from public.report_stock_value('all');
  if r.units <> 12 or r.value_cost is not null or r.value_sell <> 799.92 then raise exception 'clerk stock leak: %', row_to_json(r); end if;
  select * into r from public.report_adjustments(d, d);
  if r.qty <> -1 or r.value is not null then raise exception 'clerk adjustment leak: %', row_to_json(r); end if;
  j := public.dashboard_summary(d, d);
  if (j->>'revenue')::numeric <> 260 or j->'profit' <> 'null'::jsonb or j->'stock_value_cost' <> 'null'::jsonb
     or (j->>'can_see_cost')::boolean then
    raise exception 'clerk dashboard leak: %', j;
  end if;
  if exists (select 1 from public.stock_value_history) then raise exception 'clerk should not read snapshots'; end if;
end $$;

rollback;
select 'reports tests passed' as result;
