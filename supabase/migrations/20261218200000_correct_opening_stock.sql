-- Lets opening stock be corrected (quantity and cost) for as long as the product's only stock history is opening stock.
-- The ledger stays append-only: the old balance is taken out and the corrected one put back, both marked as opening.

create or replace function public.correct_opening_stock(p_product_id uuid, p_qty integer, p_unit_cost numeric)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  loc uuid := (select id from public.locations where is_default);
  have integer;
begin
  if not private.has_role(array['owner', 'manager']::public.app_role[]) then
    raise exception 'Your account isn''t allowed to change stock' using errcode = 'insufficient_privilege';
  end if;
  if p_qty is null or p_qty < 0 then
    raise exception 'Quantity must be 0 or more' using errcode = 'check_violation';
  end if;
  if p_qty > 0 and (p_unit_cost is null or p_unit_cost < 0) then
    raise exception 'Enter a cost per item' using errcode = 'check_violation';
  end if;
  if not exists (select 1 from public.stock_movements where product_id = p_product_id and source_type = 'opening') then
    raise exception 'This product has no opening stock to correct' using errcode = 'check_violation';
  end if;
  if exists (select 1 from public.stock_movements where product_id = p_product_id and source_type is distinct from 'opening') then
    raise exception 'Stock has been received or sold for this product since, so its opening stock can''t be changed here'
      using errcode = 'check_violation';
  end if;

  perform 1 from public.stock_levels where product_id = p_product_id and location_id = loc for update;
  select coalesce(on_hand, 0) into have from public.stock_levels where product_id = p_product_id and location_id = loc;

  if coalesce(have, 0) > 0 then
    insert into public.stock_movements (product_id, location_id, type, qty, unit_cost, source_type, note)
    values (p_product_id, loc, 'adjustment', -have, 0, 'opening', 'Opening stock corrected: old balance out');
  end if;
  if p_qty > 0 then
    insert into public.stock_movements (product_id, location_id, type, qty, unit_cost, source_type, note)
    values (p_product_id, loc, 'opening', p_qty, round(p_unit_cost, 4), 'opening', 'Opening stock corrected');
  end if;
end;
$$;

revoke execute on function public.correct_opening_stock(uuid, integer, numeric) from public, anon;
grant execute on function public.correct_opening_stock(uuid, integer, numeric) to authenticated;
