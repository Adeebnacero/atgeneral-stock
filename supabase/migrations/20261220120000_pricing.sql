-- Phase 4: pricing.
-- Every product has a saved selling price that sales and invoices start from.
-- Recommended price = pricing cost × (1 + markup), rounded by the business rule (up to the next R x9.99).
-- The pricing cost is the landed cost (the higher of average cost and the latest landed cost) unless the owner
-- types their own. Prices never change by themselves: when the recommended price moves (a shipment changes the
-- cost, or a markup changes), the product is flagged and the owner approves a new price or keeps the old one.
-- Only the owner sets prices, pricing costs and minimum margins. Every price change is kept in price_history.

-- ---------------------------------------------------------------------------
-- Rounding, same rules as packages/core/src/pricing.ts
-- ---------------------------------------------------------------------------

create or replace function public.round_price(v numeric, rule text)
returns numeric
language sql
immutable
set search_path = ''
as $$
  select case
    when v is null then null
    when v <= 0 then 0
    when rule = 'x9.99' then ceil((v + 0.01) / 10) * 10 - 0.01
    else ceil(v * 100) / 100
  end;
$$;

create or replace function public.recommended_price(cost numeric, markup_pct numeric, rule text)
returns numeric
language sql
immutable
set search_path = ''
as $$
  select case
    when cost is null or cost <= 0 or markup_pct is null then null
    else public.round_price(cost * (1 + markup_pct / 100), rule)
  end;
$$;

-- ---------------------------------------------------------------------------
-- Per-product pricing: one row per product, made with the product
-- ---------------------------------------------------------------------------

create table public.product_pricing (
  product_id           uuid primary key references public.products (id) on delete cascade,
  -- null means "use the landed cost".
  cost_override        numeric(14, 4) check (cost_override > 0),
  -- null means "use the business minimum margin".
  min_margin_pct       numeric(6, 2) check (min_margin_pct >= 0 and min_margin_pct < 100),
  sell_price           numeric(12, 2) check (sell_price >= 0),
  -- The recommended price when the price was last set or kept. When today's recommended price differs,
  -- the product needs a look.
  approved_recommended numeric(12, 2),
  price_set_at         timestamptz,
  price_set_by         uuid references auth.users (id),
  updated_at           timestamptz not null default now()
);

create trigger product_pricing_updated_at before update on public.product_pricing
  for each row execute function public.set_updated_at();

create table public.price_history (
  id           bigint generated always as identity primary key,
  product_id   uuid not null references public.products (id) on delete cascade,
  old_price    numeric(12, 2),
  new_price    numeric(12, 2) not null,
  pricing_cost numeric(14, 4),
  markup_pct   numeric(7, 2),
  recommended  numeric(12, 2),
  note         text check (length(note) <= 200),
  changed_at   timestamptz not null default now(),
  changed_by   uuid references auth.users (id) default auth.uid()
);
create index price_history_product_idx on public.price_history (product_id, id desc);

create or replace function public.products_after_insert_pricing()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.product_pricing (product_id) values (new.id) on conflict do nothing;
  return new;
end;
$$;

create trigger products_after_insert_pricing after insert on public.products
  for each row execute function public.products_after_insert_pricing();

-- ---------------------------------------------------------------------------
-- One row per product with everything the pricing screens need.
-- ---------------------------------------------------------------------------

create view public.product_pricing_list
with (security_invoker = true) as
with base as (
  select
    p.id as product_id, p.sku, p.name, p.status, p.category_id, ct.path as category_path,
    ct.ancestor_ids as category_ancestor_ids,
    coalesce(p.markup_pct, ct.effective_markup_pct) as markup_pct,
    p.markup_pct is not null as markup_is_custom,
    st.on_hand, case when st.on_hand > 0 then st.avg_cost end as avg_cost, st.last_unit_cost,
    -- greatest() skips nulls: the higher of average cost (when there's stock) and the latest landed cost.
    greatest(case when st.on_hand > 0 then st.avg_cost end, st.last_unit_cost) as landed_cost,
    pp.cost_override, pp.min_margin_pct, pp.sell_price, pp.approved_recommended, pp.price_set_at,
    coalesce(pp.min_margin_pct, bs.min_margin_pct) as effective_min_margin_pct,
    bs.rounding_rule
  from public.products p
  join public.category_tree ct on ct.id = p.category_id
  left join public.product_pricing pp on pp.product_id = p.id
  left join lateral (
    select coalesce(sum(sl.on_hand), 0)::integer as on_hand,
           case when sum(sl.on_hand) > 0 then round(sum(sl.total_value) / sum(sl.on_hand), 4) end as avg_cost,
           max(sl.last_unit_cost) as last_unit_cost
    from public.stock_levels sl where sl.product_id = p.id
  ) st on true
  left join lateral (
    select b.min_margin_pct, b.rounding_rule from public.current_business_settings b
  ) bs on true
), costed as (
  select base.*,
         coalesce(cost_override, landed_cost) as pricing_cost,
         public.recommended_price(coalesce(cost_override, landed_cost), markup_pct, coalesce(rounding_rule, 'x9.99'))
           as recommended_price
  from base
)
select
  product_id, sku, name, status, category_id, category_path, category_ancestor_ids,
  markup_pct, markup_is_custom, on_hand, avg_cost, last_unit_cost, landed_cost, cost_override, pricing_cost,
  recommended_price, sell_price, approved_recommended, price_set_at,
  min_margin_pct, effective_min_margin_pct,
  case when sell_price > 0 and pricing_cost is not null
       then round((sell_price - pricing_cost) / sell_price * 100, 2) end as margin_pct,
  case
    when sell_price is null and recommended_price is not null then 'no_price'
    when sell_price is not null and recommended_price is not null
         and recommended_price is distinct from approved_recommended then 'cost_changed'
  end as review_reason,
  coalesce(sell_price > 0 and pricing_cost is not null
           and (sell_price - pricing_cost) / sell_price * 100 < effective_min_margin_pct, false) as below_margin
from costed;

-- ---------------------------------------------------------------------------
-- Changing prices: owner only, through these functions.
-- ---------------------------------------------------------------------------

-- p: [{"product_id": "...", "price": 149.99, "note": "optional"}, ...]
-- Sets each price and marks today's recommended price as seen, which clears the flag.
-- Passing the current price keeps it (clears the flag, no history row).
create or replace function public.set_prices(p jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  cur record;
  n integer := 0;
begin
  if not private.has_role(array['owner']::public.app_role[]) then
    raise exception 'Only the owner can change prices' using errcode = 'insufficient_privilege';
  end if;
  if jsonb_typeof(p) <> 'array' or jsonb_array_length(p) = 0 then
    raise exception 'Pick at least one product' using errcode = 'check_violation';
  end if;

  for r in select * from jsonb_to_recordset(p) as x(product_id uuid, price numeric, note text) loop
    if r.price is null or r.price < 0 or r.price > 9999999999 then
      raise exception 'Enter a price of 0 or more' using errcode = 'check_violation';
    end if;
    select * into cur from public.product_pricing_list where product_id = r.product_id;
    if not found then
      raise exception 'Unknown product' using errcode = 'check_violation';
    end if;
    insert into public.product_pricing (product_id) values (r.product_id) on conflict do nothing;
    if cur.sell_price is distinct from round(r.price, 2) then
      insert into public.price_history (product_id, old_price, new_price, pricing_cost, markup_pct, recommended, note)
      values (r.product_id, cur.sell_price, round(r.price, 2), cur.pricing_cost, cur.markup_pct, cur.recommended_price,
              nullif(btrim(left(r.note, 200)), ''));
      update public.product_pricing
         set sell_price = round(r.price, 2), approved_recommended = cur.recommended_price,
             price_set_at = now(), price_set_by = auth.uid()
       where product_id = r.product_id;
    else
      update public.product_pricing set approved_recommended = cur.recommended_price where product_id = r.product_id;
    end if;
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- The cost prices are worked out from (null = landed cost) and the product's minimum margin (null = business default).
create or replace function public.set_pricing_inputs(p_product uuid, p_cost_override numeric, p_min_margin_pct numeric)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.has_role(array['owner']::public.app_role[]) then
    raise exception 'Only the owner can change pricing' using errcode = 'insufficient_privilege';
  end if;
  if not exists (select 1 from public.products where id = p_product) then
    raise exception 'Unknown product' using errcode = 'check_violation';
  end if;
  if p_cost_override is not null and (p_cost_override <= 0 or p_cost_override > 9999999999) then
    raise exception 'Enter a cost above 0, or leave it blank to use the landed cost' using errcode = 'check_violation';
  end if;
  if p_min_margin_pct is not null and (p_min_margin_pct < 0 or p_min_margin_pct >= 100) then
    raise exception 'Enter a minimum margin from 0 to 99%%, or leave it blank' using errcode = 'check_violation';
  end if;
  insert into public.product_pricing (product_id, cost_override, min_margin_pct)
  values (p_product, round(p_cost_override, 4), p_min_margin_pct)
  on conflict (product_id) do update
    set cost_override = excluded.cost_override, min_margin_pct = excluded.min_margin_pct;
end;
$$;

-- ---------------------------------------------------------------------------
-- Starting prices: every existing product gets a row; the ones with a cost and a markup start at the
-- recommended price.
-- ---------------------------------------------------------------------------

insert into public.product_pricing (product_id)
select id from public.products
on conflict do nothing;

with start as (
  select product_id, recommended_price, pricing_cost, markup_pct
  from public.product_pricing_list where recommended_price is not null
), upd as (
  update public.product_pricing pp
     set sell_price = s.recommended_price, approved_recommended = s.recommended_price, price_set_at = now()
    from start s
   where pp.product_id = s.product_id and pp.sell_price is null
  returning pp.product_id
)
insert into public.price_history (product_id, old_price, new_price, pricing_cost, markup_pct, recommended, note, changed_by)
select s.product_id, null, s.recommended_price, s.pricing_cost, s.markup_pct, s.recommended_price, 'Starting price', null
from start s join upd u on u.product_id = s.product_id;

-- ---------------------------------------------------------------------------
-- Audit, permissions
-- ---------------------------------------------------------------------------

create trigger audit_product_pricing after insert or update or delete on public.product_pricing
  for each row execute function public.audit_row('product_id');

do $$
declare
  t text;
begin
  foreach t in array array['product_pricing', 'price_history'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('revoke insert, update, delete, truncate on public.%I from authenticated', t);
    execute format('create policy "%s: signed-in read" on public.%I for select to authenticated using (true)', t, t);
  end loop;
end $$;

revoke all on public.product_pricing_list from anon;

revoke execute on function public.products_after_insert_pricing() from public, anon, authenticated;
revoke execute on function public.round_price(numeric, text) from public, anon;
revoke execute on function public.recommended_price(numeric, numeric, text) from public, anon;
revoke execute on function public.set_prices(jsonb) from public, anon;
revoke execute on function public.set_pricing_inputs(uuid, numeric, numeric) from public, anon;
grant execute on function public.round_price(numeric, text) to authenticated;
grant execute on function public.recommended_price(numeric, numeric, text) to authenticated;
grant execute on function public.set_prices(jsonb) to authenticated;
grant execute on function public.set_pricing_inputs(uuid, numeric, numeric) to authenticated;
