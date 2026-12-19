-- Phase 3: sales, invoice sales, reversals, adjustments, stock takes, low stock.
begin;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000001', 'owner@example.com'),
  ('00000000-0000-0000-0000-000000000002', 'viewer@example.com');
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';

do $$
declare
  cat uuid; sub uuid; other uuid; a uuid; b uuid; c uuid; ch uuid; s1 uuid; s2 uuid; inv uuid; cust uuid; cnt uuid;
  dmg uuid; found_r uuid; r record; n integer;
begin
  insert into public.categories (name, markup_pct) values ('Padel', 50) returning id into cat;
  insert into public.categories (name, parent_id) values ('Balls', cat) returning id into sub;
  insert into public.categories (name, markup_pct) values ('Tape', 40) returning id into other;
  insert into public.products (name, category_id, slug, reorder_level) values ('Grip socks', cat, '', 2) returning id into a;
  insert into public.products (name, category_id, slug) values ('Balls 3-pack', sub, '') returning id into b;
  insert into public.products (name, category_id, slug, reorder_level) values ('Sports tape', other, '', 5) returning id into c;
  perform public.record_opening_stock(jsonb_build_array(
    jsonb_build_object('product_id', a, 'qty', 10, 'unit_cost', 50),
    jsonb_build_object('product_id', b, 'qty', 4, 'unit_cost', 30),
    jsonb_build_object('product_id', c, 'qty', 3, 'unit_cost', 12)));

  select id into ch from public.sales_channels where name = 'Market';
  if ch is null then raise exception 'channels not seeded'; end if;

  -- A sale takes stock out at average cost.
  s1 := public.record_sale(jsonb_build_object('channel_id', ch, 'lines', jsonb_build_array(
    jsonb_build_object('product_id', a, 'qty', 3, 'unit_price', 99.99),
    jsonb_build_object('product_id', b, 'qty', 1, 'unit_price', 60))));
  select * into r from public.sale_list where id = s1;
  if r.reference <> 'SAL-0001' or r.total <> 359.97 or r.cost <> 180 or r.profit <> 179.97 or r.channel_name <> 'Market' then
    raise exception 'sale wrong: %', row_to_json(r);
  end if;
  if (select on_hand from public.product_stock where product_id = a) <> 7 then raise exception 'stock not reduced'; end if;

  -- Selling more than is on hand is blocked, and nothing is written.
  begin
    perform public.record_sale(jsonb_build_object('lines', jsonb_build_array(
      jsonb_build_object('product_id', c, 'qty', 2, 'unit_price', 20),
      jsonb_build_object('product_id', c, 'qty', 2, 'unit_price', 20))));
    raise exception 'overselling should be refused';
  exception when check_violation then
    if sqlerrm not like 'Not enough stock of Sports tape%' then raise; end if;
  end;
  if (select count(*) from public.sales) <> 1 then raise exception 'failed sale left rows'; end if;

  -- Sales can't be edited directly.
  begin
    update public.sales set note = 'x' where id = s1;
    raise exception 'direct edits to sales should be refused';
  exception when check_violation or insufficient_privilege then null;
  end;

  -- Reversal puts stock back at exactly the same value.
  perform public.reverse_sale(s1);
  select * into r from public.product_stock where product_id = a;
  if r.on_hand <> 10 or r.stock_value <> 500 then raise exception 'reversal wrong: %', row_to_json(r); end if;
  begin
    perform public.reverse_sale(s1);
    raise exception 'double reversal should be refused';
  exception when check_violation then null;
  end;

  -- From an invoice: only issued/paid, only once.
  insert into public.customers (name) values ('Club') returning id into cust;
  insert into public.documents (kind, customer_id, bill_to_name) values ('invoice', cust, 'Club') returning id into inv;
  insert into public.document_lines (document_id, product_id, description, qty, unit_price) values (inv, a, 'Grip socks', 2, 100);
  begin
    perform public.record_sale(jsonb_build_object('document_id', inv, 'lines', jsonb_build_array(jsonb_build_object('product_id', a, 'qty', 2, 'unit_price', 100))));
    raise exception 'draft invoice sale should be refused';
  exception when check_violation then null;
  end;
  update public.documents set status = 'issued' where id = inv;
  s2 := public.record_sale(jsonb_build_object('document_id', inv, 'lines', jsonb_build_array(jsonb_build_object('product_id', a, 'qty', 2, 'unit_price', 100))));
  if (select customer_id from public.sales where id = s2) <> cust then raise exception 'customer not taken from invoice'; end if;
  begin
    perform public.record_sale(jsonb_build_object('document_id', inv, 'lines', jsonb_build_array(jsonb_build_object('product_id', a, 'qty', 1, 'unit_price', 100))));
    raise exception 'second sale for an invoice should be refused';
  exception when unique_violation then null;
  end;

  -- Adjustments: reason decides direction; stock in comes at current average.
  select id into dmg from public.adjustment_reasons where name = 'Damaged';
  select id into found_r from public.adjustment_reasons where name = 'Found';
  perform public.record_adjustment(b, dmg, 1, current_date, 'Split');
  if (select on_hand from public.product_stock where product_id = b) <> 3 then raise exception 'damage not taken out'; end if;
  begin
    perform public.record_adjustment(b, dmg, 5);
    raise exception 'adjusting below zero should be refused';
  exception when check_violation then null;
  end;
  perform public.record_adjustment(b, found_r, 1);
  select * into r from public.adjustment_list where product_id = b and qty > 0;
  if r.unit_cost <> 30 or r.reason_name <> 'Found' then raise exception 'found adjustment wrong: %', row_to_json(r); end if;

  -- Stock take for one category includes its sub-categories only.
  cnt := public.start_stock_count(cat, null);
  if (select count(*) from public.stock_count_lines where count_id = cnt) <> 2 then raise exception 'category count should have 2 lines'; end if;
  if (select scope_label from public.stock_counts where id = cnt) <> 'Padel' then raise exception 'scope label wrong'; end if;
  begin
    perform public.start_stock_count(null, null);
    raise exception 'second open count should be refused';
  exception when unique_violation then null;
  end;
  begin
    update public.stock_count_lines set expected = 99 where count_id = cnt;
    raise exception 'expected should be locked';
  exception when check_violation then null;
  end;
  update public.stock_count_lines set counted = 6 where count_id = cnt and product_id = a; -- system has 8
  n := public.post_stock_count(cnt, current_date);
  if n <> 1 then raise exception 'one correction expected, got %', n; end if;
  if (select on_hand from public.product_stock where product_id = a) <> 6 then raise exception 'count not applied'; end if;
  if (select on_hand from public.product_stock where product_id = b) <> 4 then raise exception 'uncounted line should be skipped'; end if;
  begin
    update public.stock_count_lines set counted = 1 where count_id = cnt and product_id = b;
    raise exception 'posted count should be locked';
  exception when check_violation then null;
  end;

  cnt := public.start_stock_count(null, 'Year end');
  if (select count(*) from public.stock_count_lines where count_id = cnt) <> 3 then raise exception 'full count should have 3 lines'; end if;
  perform public.cancel_stock_count(cnt);

  -- Low stock: at or below the reorder level.
  if not exists (select 1 from public.low_stock where product_id = c) then raise exception 'tape should be low (3 <= 5)'; end if;
  if exists (select 1 from public.low_stock where product_id = a) then raise exception 'socks should not be low (6 > 2)'; end if;
end $$;

-- A viewer can't record anything.
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
do $$
begin
  begin
    perform public.start_stock_count(null, null);
    raise exception 'viewer should not start a count';
  exception when insufficient_privilege then null;
  end;
end $$;

rollback;
select 'stock operations tests passed' as result;
