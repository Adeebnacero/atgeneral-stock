-- Phase 4: rounding, recommended price, saved prices, flags, history, owner-only changes.
begin;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000001', 'owner@example.com'),
  ('00000000-0000-0000-0000-000000000003', 'manager@example.com');
update public.profiles set role = 'manager' where user_id = '00000000-0000-0000-0000-000000000003';
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';

do $$
declare
  cat uuid; a uuid; b uuid; r record; n integer;
begin
  -- Rounding matches packages/core/src/pricing.ts.
  if public.round_price(905.54, 'x9.99') <> 909.99 then raise exception 'x9.99 rounding of 905.54'; end if;
  if public.round_price(99.99, 'x9.99') <> 99.99 then raise exception '99.99 should stay'; end if;
  if public.round_price(100, 'x9.99') <> 109.99 then raise exception '100 should go to 109.99'; end if;
  if public.round_price(10.001, 'none') <> 10.01 then raise exception 'none rounds up to the cent'; end if;
  if public.recommended_price(null, 50, 'x9.99') is not null then raise exception 'no cost, no recommendation'; end if;

  insert into public.categories (name, markup_pct) values ('Padel', 50) returning id into cat;
  insert into public.products (name, category_id, slug) values ('Grip socks', cat, '') returning id into a;
  insert into public.products (name, category_id, slug) values ('Racket bag', cat, '') returning id into b;

  -- A new product gets a pricing row; with no cost there's nothing to review yet.
  select * into r from public.product_pricing_list where product_id = a;
  if not found or r.sell_price is not null or r.recommended_price is not null or r.review_reason is not null then
    raise exception 'new product pricing wrong: %', row_to_json(r);
  end if;

  perform public.record_opening_stock(jsonb_build_array(
    jsonb_build_object('product_id', a, 'qty', 10, 'unit_cost', 50),
    jsonb_build_object('product_id', b, 'qty', 2, 'unit_cost', 400)));

  -- Cost 50 × 1.5 = 75 → R 79.99. No saved price yet, so it's flagged.
  select * into r from public.product_pricing_list where product_id = a;
  if r.landed_cost <> 50 or r.pricing_cost <> 50 or r.recommended_price <> 79.99 or r.review_reason <> 'no_price' then
    raise exception 'recommended wrong: %', row_to_json(r);
  end if;

  -- Approving sets the price, clears the flag and writes history.
  n := public.set_prices(jsonb_build_array(
    jsonb_build_object('product_id', a, 'price', 79.99),
    jsonb_build_object('product_id', b, 'price', 649.99, 'note', 'Launch price')));
  if n <> 2 then raise exception 'set_prices count %', n; end if;
  select * into r from public.product_pricing_list where product_id = a;
  if r.sell_price <> 79.99 or r.review_reason is not null or r.margin_pct <> 37.49 or r.below_margin then
    raise exception 'approved price wrong: %', row_to_json(r);
  end if;
  select * into r from public.price_history where product_id = b;
  if r.old_price is not null or r.new_price <> 649.99 or r.recommended <> 609.99 or r.note <> 'Launch price' then
    raise exception 'history wrong: %', row_to_json(r);
  end if;

  -- A markup change moves the recommended price: flagged, the saved price doesn't change by itself.
  update public.products set markup_pct = 100 where id = a;
  select * into r from public.product_pricing_list where product_id = a;
  if r.recommended_price <> 109.99 or r.sell_price <> 79.99 or r.review_reason <> 'cost_changed' then
    raise exception 'markup change should flag: %', row_to_json(r);
  end if;

  -- Keeping the current price clears the flag without a history row.
  perform public.set_prices(jsonb_build_array(jsonb_build_object('product_id', a, 'price', 79.99)));
  select * into r from public.product_pricing_list where product_id = a;
  if r.review_reason is not null then raise exception 'keep should clear the flag'; end if;
  if (select count(*) from public.price_history where product_id = a) <> 1 then raise exception 'keep should not add history'; end if;

  -- The owner's own cost and minimum margin.
  perform public.set_pricing_inputs(a, 75, 30);
  select * into r from public.product_pricing_list where product_id = a;
  if r.pricing_cost <> 75 or r.landed_cost <> 50 or r.recommended_price <> 159.99 or r.review_reason <> 'cost_changed'
     or r.effective_min_margin_pct <> 30 or not r.below_margin then
    raise exception 'cost override wrong: %', row_to_json(r);
  end if;
  perform public.set_pricing_inputs(a, null, null);
  select * into r from public.product_pricing_list where product_id = a;
  if r.pricing_cost <> 50 or r.effective_min_margin_pct <> 20 then raise exception 'clearing inputs wrong: %', row_to_json(r); end if;

  begin
    perform public.set_pricing_inputs(a, 0, null);
    raise exception 'zero cost should be refused';
  exception when check_violation then null;
  end;
  begin
    perform public.set_prices(jsonb_build_array(jsonb_build_object('product_id', a, 'price', -1)));
    raise exception 'negative price should be refused';
  exception when check_violation then null;
  end;

  -- Prices can't be written directly.
  begin
    update public.product_pricing set sell_price = 1 where product_id = a;
    raise exception 'direct price edit should be refused';
  exception when insufficient_privilege then null;
  end;
end $$;

-- A manager can read prices but not change them.
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
do $$
declare
  a uuid := (select id from public.products where name = 'Grip socks');
begin
  if (select sell_price from public.product_pricing_list where product_id = a) <> 79.99 then raise exception 'manager should read prices'; end if;
  begin
    perform public.set_prices(jsonb_build_array(jsonb_build_object('product_id', a, 'price', 1)));
    raise exception 'manager should not set prices';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.set_pricing_inputs(a, 10, null);
    raise exception 'manager should not set pricing cost';
  exception when insufficient_privilege then null;
  end;
end $$;

rollback;
select 'pricing tests passed' as result;
