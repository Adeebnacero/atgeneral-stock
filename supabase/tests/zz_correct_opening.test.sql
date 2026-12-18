-- Opening stock can be corrected until other stock history exists.
begin;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-000000000001', 'owner@example.com');
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';

do $$
declare
  cat uuid; p uuid; sh uuid;
begin
  insert into public.categories (name, markup_pct) values ('Socks', 50) returning id into cat;
  insert into public.products (name, category_id, slug) values ('Grip socks', cat, '') returning id into p;
  perform public.record_opening_stock(jsonb_build_array(jsonb_build_object('product_id', p, 'qty', 2, 'unit_cost', 50)));

  perform public.correct_opening_stock(p, 5, 42.5);
  if (select on_hand from public.product_stock where product_id = p) <> 5 or (select avg_cost from public.product_stock where product_id = p) <> 42.5 then
    raise exception 'correction not applied: %', (select row_to_json(ps) from public.product_stock ps where product_id = p);
  end if;
  perform public.correct_opening_stock(p, 3, 40);
  if (select stock_value from public.product_stock where product_id = p) <> 120 then raise exception 'value should be 3 x 40'; end if;

  insert into public.suppliers (name) values ('Local shop');
  insert into public.shipments (supplier_id) select id from public.suppliers where name = 'Local shop' returning id into sh;
  insert into public.shipment_lines (shipment_id, product_id, qty, unit_price) values (sh, p, 1, 60);
  perform public.receive_shipment(sh);
  begin
    perform public.correct_opening_stock(p, 1, 1);
    raise exception 'correction after a receipt should be refused';
  exception when check_violation then null;
  end;
end $$;

rollback;
select 'opening correction tests passed' as result;
