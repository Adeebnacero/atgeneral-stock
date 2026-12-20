-- Phase 5: dashboard and reports.
-- Reports read through these functions so cost and profit only reach the owner and managers: for clerks and viewers
-- every cost, profit and stock-value-at-cost figure comes back empty.
-- A sale is a recorded sale (reversed ones don't count), including invoices recorded as a sale.
-- Stock value is saved every night so the dashboard can show how it moves over time.

-- ---------------------------------------------------------------------------
-- Who may see cost and profit
-- ---------------------------------------------------------------------------

create or replace function private.can_see_cost()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_role(array['owner', 'manager']::public.app_role[]);
$$;

revoke all on function private.can_see_cost() from public, anon;
grant execute on function private.can_see_cost() to authenticated;

create or replace function public.can_see_cost()
returns boolean
language sql
stable
set search_path = ''
as $$
  select private.can_see_cost();
$$;

-- ---------------------------------------------------------------------------
-- Sales, grouped by day, month, product, category, channel or customer. Both dates are included.
-- ---------------------------------------------------------------------------

create or replace function public.report_sales(p_from date, p_to date, p_group text)
returns table (
  key text, label text, sales integer, qty integer, revenue numeric, cost numeric, profit numeric
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  show_cost boolean := private.can_see_cost();
begin
  if auth.uid() is null then
    raise exception 'Sign in first' using errcode = 'insufficient_privilege';
  end if;
  if p_from is null or p_to is null or p_from > p_to then
    raise exception 'Pick a start date on or before the end date' using errcode = 'check_violation';
  end if;
  if p_group not in ('day', 'month', 'product', 'category', 'channel', 'customer') then
    raise exception 'Unknown grouping %', p_group using errcode = 'check_violation';
  end if;

  return query
  with lines as (
    select s.id as sale_id, s.sold_on, l.qty, l.line_total, round(l.qty * l.unit_cost, 2) as line_cost,
           case p_group
             when 'day' then s.sold_on::text
             when 'month' then to_char(s.sold_on, 'YYYY-MM')
             when 'product' then p.id::text
             when 'category' then p.category_id::text
             when 'channel' then coalesce(s.channel_id::text, '')
             when 'customer' then coalesce(s.customer_id::text, '')
           end as k,
           case p_group
             when 'day' then to_char(s.sold_on, 'FMDD Mon YYYY')
             when 'month' then to_char(s.sold_on, 'FMMonth YYYY')
             when 'product' then p.name || ' (' || p.sku || ')'
             when 'category' then ct.path
             when 'channel' then coalesce(ch.name, 'Not set')
             when 'customer' then coalesce(cu.name, 'Walk-in / not set')
           end as lbl
    from public.sales s
    join public.sale_lines l on l.sale_id = s.id
    join public.products p on p.id = l.product_id
    left join public.category_tree ct on ct.id = p.category_id
    left join public.sales_channels ch on ch.id = s.channel_id
    left join public.customers cu on cu.id = s.customer_id
    where s.status = 'recorded' and s.sold_on between p_from and p_to
  ), grouped as (
    select k, min(lbl) as lbl, count(distinct sale_id)::integer as n, sum(lines.qty)::integer as q,
           sum(line_total) as rev, sum(line_cost) as cst
    from lines group by k
  )
  select g.k, g.lbl, g.n, g.q, g.rev,
         case when show_cost then g.cst end,
         case when show_cost then g.rev - g.cst end
  from grouped g
  order by case when p_group in ('day', 'month') then g.k end,
           g.rev desc, g.lbl;
end;
$$;

-- ---------------------------------------------------------------------------
-- Stock value today, grouped by category or by stock partner (the preferred partner, else the first by name).
-- Value at selling price uses each product's saved price; products without one are counted in unpriced_units.
-- ---------------------------------------------------------------------------

create or replace function public.report_stock_value(p_group text)
returns table (
  key text, label text, products integer, units integer, value_cost numeric, value_sell numeric, unpriced_units integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  show_cost boolean := private.can_see_cost();
begin
  if auth.uid() is null then
    raise exception 'Sign in first' using errcode = 'insufficient_privilege';
  end if;
  if p_group not in ('category', 'partner', 'all') then
    raise exception 'Unknown grouping %', p_group using errcode = 'check_violation';
  end if;

  return query
  with stock as (
    select sl.product_id, sum(sl.on_hand)::integer as on_hand, sum(sl.total_value) as total_value
    from public.stock_levels sl group by sl.product_id having sum(sl.on_hand) > 0
  ), prod_rows as (
    select st.product_id, st.on_hand, st.total_value, pp.sell_price,
           case p_group
             when 'category' then p.category_id::text
             when 'partner' then coalesce(sup.id::text, '')
             else 'all'
           end as k,
           case p_group
             when 'category' then ct.path
             when 'partner' then coalesce(sup.name, 'No partner')
             else 'All stock'
           end as lbl
    from stock st
    join public.products p on p.id = st.product_id
    left join public.category_tree ct on ct.id = p.category_id
    left join public.product_pricing pp on pp.product_id = p.id
    left join lateral (
      select s.id, s.name from public.supplier_products x join public.suppliers s on s.id = x.supplier_id
      where x.product_id = p.id order by x.preferred desc, s.name limit 1
    ) sup on true
  ), grouped as (
    select k, min(lbl) as lbl, count(*)::integer as n, sum(on_hand)::integer as u,
           round(sum(total_value), 2) as vc,
           coalesce(sum(on_hand * sell_price) filter (where sell_price is not null), 0) as vs,
           coalesce(sum(on_hand) filter (where sell_price is null), 0)::integer as unpriced
    from prod_rows group by k
  )
  select g.k, g.lbl, g.n, g.u, case when show_cost then g.vc end, g.vs, g.unpriced
  from grouped g
  order by g.vs desc, g.lbl;
end;
$$;

-- ---------------------------------------------------------------------------
-- Stock adjustments and write-offs in a date range. Value (at cost) only for the owner and managers.
-- ---------------------------------------------------------------------------

create or replace function public.report_adjustments(p_from date, p_to date)
returns table (
  id uuid, adjusted_on date, product_id uuid, product_name text, sku text, reason_name text,
  direction public.stock_direction, qty integer, value numeric, note text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  show_cost boolean := private.can_see_cost();
begin
  if auth.uid() is null then
    raise exception 'Sign in first' using errcode = 'insufficient_privilege';
  end if;
  if p_from is null or p_to is null or p_from > p_to then
    raise exception 'Pick a start date on or before the end date' using errcode = 'check_violation';
  end if;
  return query
  select a.id, a.adjusted_on, a.product_id, p.name, p.sku, r.name, r.direction, a.qty,
         case when show_cost then round(a.qty * a.unit_cost, 2) end, a.note
  from public.stock_adjustments a
  join public.products p on p.id = a.product_id
  join public.adjustment_reasons r on r.id = a.reason_id
  where a.adjusted_on between p_from and p_to
  order by a.adjusted_on desc, a.created_at desc;
end;
$$;

-- ---------------------------------------------------------------------------
-- Dashboard headline figures for a period.
-- ---------------------------------------------------------------------------

create or replace function public.dashboard_summary(p_from date, p_to date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  show_cost boolean := private.can_see_cost();
  s record;
  st record;
  o record;
  review integer;
  low integer;
  out_of integer;
begin
  if auth.uid() is null then
    raise exception 'Sign in first' using errcode = 'insufficient_privilege';
  end if;
  if p_from is null or p_to is null or p_from > p_to then
    raise exception 'Pick a start date on or before the end date' using errcode = 'check_violation';
  end if;

  select count(distinct x.id)::integer as sales, coalesce(sum(l.qty), 0)::integer as items,
         coalesce(sum(l.line_total), 0) as revenue, coalesce(sum(round(l.qty * l.unit_cost, 2)), 0) as cost
    into s
  from public.sales x join public.sale_lines l on l.sale_id = x.id
  where x.status = 'recorded' and x.sold_on between p_from and p_to;

  select coalesce(sum(units), 0)::integer as units, coalesce(sum(products), 0)::integer as products,
         coalesce(sum(value_cost), 0) as value_cost, coalesce(sum(value_sell), 0) as value_sell,
         coalesce(sum(unpriced_units), 0)::integer as unpriced_units
    into st
  from public.report_stock_value('all');

  select count(*)::integer as n, coalesce(sum(total), 0) as total,
         count(*) filter (where overdue)::integer as overdue_n,
         coalesce(sum(total) filter (where overdue), 0) as overdue_total
    into o
  from public.document_list where kind = 'invoice' and status = 'issued';

  select count(*)::integer into review from public.product_pricing_list
  where status = 'active' and review_reason is not null;

  select count(*) filter (where on_hand > 0)::integer, count(*) filter (where on_hand <= 0)::integer
    into low, out_of
  from public.low_stock;

  return jsonb_build_object(
    'can_see_cost', show_cost,
    'sales', s.sales,
    'items', s.items,
    'revenue', s.revenue,
    'cost', case when show_cost then s.cost end,
    'profit', case when show_cost then s.revenue - s.cost end,
    'margin_pct', case when show_cost and s.revenue > 0 then round((s.revenue - s.cost) / s.revenue * 100, 1) end,
    'stock_units', st.units,
    'stock_products', st.products,
    'stock_value_cost', case when show_cost then st.value_cost end,
    'stock_value_sell', st.value_sell,
    'stock_unpriced_units', st.unpriced_units,
    'unpaid_count', o.n,
    'unpaid_total', o.total,
    'overdue_count', o.overdue_n,
    'overdue_total', o.overdue_total,
    'prices_to_review', review,
    'low_stock', low,
    'out_of_stock', out_of
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Nightly stock value: one row per category per day. Written only by take_stock_snapshot().
-- ---------------------------------------------------------------------------

create table public.stock_value_snapshots (
  taken_on       date not null,
  category_id    uuid not null references public.categories (id) on delete cascade,
  units          integer not null,
  value_cost     numeric(16, 2) not null,
  value_sell     numeric(16, 2) not null,
  unpriced_units integer not null default 0,
  taken_at       timestamptz not null default now(),
  primary key (taken_on, category_id)
);

alter table public.stock_value_snapshots enable row level security;
revoke all on public.stock_value_snapshots from anon;
revoke insert, update, delete, truncate on public.stock_value_snapshots from authenticated;
create policy "stock_value_snapshots: owner and managers read" on public.stock_value_snapshots
  for select to authenticated using ((select private.can_see_cost()));

-- Saves today's stock value (South African date). Running it again the same day replaces that day's rows.
create or replace function public.take_stock_snapshot()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  d date := (now() at time zone 'Africa/Johannesburg')::date;
  n integer;
begin
  delete from public.stock_value_snapshots where taken_on = d;
  insert into public.stock_value_snapshots (taken_on, category_id, units, value_cost, value_sell, unpriced_units)
  select d, p.category_id, sum(st.on_hand)::integer, round(sum(st.total_value), 2),
         round(coalesce(sum(st.on_hand * pp.sell_price) filter (where pp.sell_price is not null), 0), 2),
         coalesce(sum(st.on_hand) filter (where pp.sell_price is null), 0)::integer
  from (
    select sl.product_id, sum(sl.on_hand) as on_hand, sum(sl.total_value) as total_value
    from public.stock_levels sl group by sl.product_id having sum(sl.on_hand) > 0
  ) st
  join public.products p on p.id = st.product_id
  left join public.product_pricing pp on pp.product_id = p.id
  group by p.category_id;
  get diagnostics n = row_count;
  return n;
end;
$$;

-- Day-by-day totals for the dashboard trend (owner and managers only; others get nothing).
create view public.stock_value_history
with (security_invoker = true) as
select taken_on, sum(units)::integer as units, sum(value_cost) as value_cost, sum(value_sell) as value_sell
from public.stock_value_snapshots
group by taken_on;

-- ---------------------------------------------------------------------------
-- Permissions
-- ---------------------------------------------------------------------------

revoke all on public.stock_value_history from anon;

revoke execute on function public.can_see_cost() from public, anon;
revoke execute on function public.report_sales(date, date, text) from public, anon;
revoke execute on function public.report_stock_value(text) from public, anon;
revoke execute on function public.report_adjustments(date, date) from public, anon;
revoke execute on function public.dashboard_summary(date, date) from public, anon;
revoke execute on function public.take_stock_snapshot() from public, anon, authenticated;
grant execute on function public.can_see_cost() to authenticated;
grant execute on function public.report_sales(date, date, text) to authenticated;
grant execute on function public.report_stock_value(text) to authenticated;
grant execute on function public.report_adjustments(date, date) to authenticated;
grant execute on function public.dashboard_summary(date, date) to authenticated;

-- First snapshot now, so the trend starts today.
select public.take_stock_snapshot();

-- Every night at 23:55 South African time (21:55 UTC). pg_cron exists on Supabase; plain Postgres (CI) skips this.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('nightly-stock-snapshot', '55 21 * * *', 'select public.take_stock_snapshot()');
  end if;
end $$;
