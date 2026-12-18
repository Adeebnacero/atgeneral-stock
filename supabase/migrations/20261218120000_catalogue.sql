-- Phase 1: the product catalogue.
-- Categories (up to three levels, markup and duty inherited from the parent), stock partners,
-- products with system-made SKUs, which partner supplies which product, and product photos.
-- Everyone signed in can read; the owner and managers change. Every change is audited.

create type public.supplier_kind as enum ('local', 'import');
create type public.product_status as enum ('active', 'archived');

-- ---------------------------------------------------------------------------
-- Categories
-- ---------------------------------------------------------------------------

create table public.categories (
  id               uuid primary key default gen_random_uuid(),
  name             text not null check (length(btrim(name)) between 1 and 80),
  parent_id        uuid references public.categories (id) on delete restrict,
  -- null on a sub-category means "use the parent's". Top-level categories must set a markup.
  markup_pct       numeric(7, 2) check (markup_pct >= 0 and markup_pct <= 1000),
  default_duty_pct numeric(6, 2) check (default_duty_pct >= 0 and default_duty_pct <= 100),
  sort_order       integer not null default 0,
  created_at       timestamptz not null default now(),
  created_by       uuid references auth.users (id) default auth.uid(),
  updated_at       timestamptz not null default now(),
  constraint categories_not_own_parent check (parent_id is distinct from id),
  constraint categories_top_level_markup check (parent_id is not null or markup_pct is not null)
);

-- Names are unique among siblings, ignoring case.
create unique index categories_sibling_name_key
  on public.categories (coalesce(parent_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(btrim(name)));
create index categories_parent_idx on public.categories (parent_id);

create trigger categories_updated_at before update on public.categories
  for each row execute function public.set_updated_at();

-- No loops, and at most three levels (category, sub-category, sub-sub-category).
create or replace function public.check_category_tree()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  depth_above int := 0;
  depth_below int;
  cursor_id uuid := new.parent_id;
begin
  while cursor_id is not null loop
    if cursor_id = new.id then
      raise exception 'A category can''t sit inside itself or one of its own sub-categories'
        using errcode = 'check_violation';
    end if;
    depth_above := depth_above + 1;
    select parent_id into cursor_id from public.categories where id = cursor_id;
  end loop;

  with recursive below as (
    select id, 0 as d from public.categories where id = new.id
    union all
    select c.id, b.d + 1 from public.categories c join below b on c.parent_id = b.id
  )
  select coalesce(max(d), 0) into depth_below from below;

  if depth_above + 1 + depth_below > 3 then
    raise exception 'Categories can be at most three levels deep'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger categories_tree before insert or update of parent_id on public.categories
  for each row execute function public.check_category_tree();

-- The whole tree with full path, depth and the markup and duty each category actually uses.
create view public.category_tree
with (security_invoker = true) as
with recursive t as (
  select c.id, c.name, c.parent_id, c.markup_pct, c.default_duty_pct, c.sort_order,
         1 as depth,
         c.name::text as path,
         array[c.id] as ancestor_ids,
         array[lpad(c.sort_order::text, 6, '0') || lower(c.name)] as sort_key,
         c.markup_pct as effective_markup_pct,
         coalesce(c.default_duty_pct, 0) as effective_duty_pct
  from public.categories c
  where c.parent_id is null
  union all
  select c.id, c.name, c.parent_id, c.markup_pct, c.default_duty_pct, c.sort_order,
         t.depth + 1,
         t.path || ' › ' || c.name,
         t.ancestor_ids || c.id,
         t.sort_key || (lpad(c.sort_order::text, 6, '0') || lower(c.name)),
         coalesce(c.markup_pct, t.effective_markup_pct),
         coalesce(c.default_duty_pct, t.effective_duty_pct)
  from public.categories c
  join t on c.parent_id = t.id
)
select id, name, parent_id, markup_pct, default_duty_pct, sort_order, depth, path, ancestor_ids, sort_key,
       effective_markup_pct, effective_duty_pct
from t;

-- ---------------------------------------------------------------------------
-- Stock partners (suppliers)
-- ---------------------------------------------------------------------------

create table public.suppliers (
  id            uuid primary key default gen_random_uuid(),
  name          text not null check (length(btrim(name)) between 1 and 120),
  kind          public.supplier_kind not null default 'local',
  country       text not null default 'South Africa' check (length(btrim(country)) between 1 and 80),
  currency      char(3) not null default 'ZAR' check (currency ~ '^[A-Z]{3}$'),
  -- Botswana, Eswatini, Lesotho or Namibia: no 10% uplift when SARS works out import VAT.
  sacu          boolean not null default false,
  payment_terms text check (length(payment_terms) <= 120),
  contact_name  text check (length(contact_name) <= 120),
  email         text check (length(email) <= 254),
  phone         text check (length(phone) <= 40),
  website       text check (length(website) <= 254),
  notes         text check (length(notes) <= 2000),
  active        boolean not null default true,
  created_at    timestamptz not null default now(),
  created_by    uuid references auth.users (id) default auth.uid(),
  updated_at    timestamptz not null default now(),
  constraint suppliers_local_in_rand check (kind = 'import' or currency = 'ZAR')
);

create unique index suppliers_name_key on public.suppliers (lower(btrim(name)));

create trigger suppliers_updated_at before update on public.suppliers
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Products
-- ---------------------------------------------------------------------------

create sequence public.product_sku_seq start 1;

create table public.products (
  id            uuid primary key default gen_random_uuid(),
  sku           text not null default ('ATG-' || lpad(nextval('public.product_sku_seq')::text, 5, '0')),
  barcode       text check (length(btrim(barcode)) between 1 and 64),
  name          text not null check (length(btrim(name)) between 1 and 160),
  slug          text not null,
  description   text check (length(description) <= 5000),
  category_id   uuid not null references public.categories (id) on delete restrict,
  brand         text check (length(brand) <= 80),
  hs_code       text check (hs_code ~ '^[0-9. ]{2,20}$'),
  -- null means "use the category's".
  duty_pct      numeric(6, 2) check (duty_pct >= 0 and duty_pct <= 100),
  markup_pct    numeric(7, 2) check (markup_pct >= 0 and markup_pct <= 1000),
  reorder_level integer not null default 0 check (reorder_level >= 0),
  status        public.product_status not null default 'active',
  web_visible   boolean not null default false,
  created_at    timestamptz not null default now(),
  created_by    uuid references auth.users (id) default auth.uid(),
  updated_at    timestamptz not null default now()
);

create unique index products_sku_key on public.products (sku);
create unique index products_barcode_key on public.products (barcode) where barcode is not null;
create unique index products_slug_key on public.products (slug);
create index products_category_idx on public.products (category_id);
create index products_name_idx on public.products (lower(name));

alter sequence public.product_sku_seq owned by public.products.sku;

-- The website address part, made once from the name and SKU so links never break.
create or replace function public.products_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.slug is null or btrim(new.slug) = '' then
      new.slug := trim(both '-' from regexp_replace(lower(new.name), '[^a-z0-9]+', '-', 'g'));
      new.slug := case when new.slug = '' then '' else new.slug || '-' end || lower(new.sku);
    end if;
  elsif new.sku is distinct from old.sku then
    raise exception 'SKUs can''t be changed once made' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger products_before_write before insert or update on public.products
  for each row execute function public.products_before_write();
create trigger products_updated_at before update on public.products
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Which partner supplies which product
-- ---------------------------------------------------------------------------

create table public.supplier_products (
  id              uuid primary key default gen_random_uuid(),
  supplier_id     uuid not null references public.suppliers (id) on delete cascade,
  product_id      uuid not null references public.products (id) on delete cascade,
  supplier_sku    text check (length(supplier_sku) <= 64),
  last_unit_price numeric(14, 4) check (last_unit_price >= 0),
  currency        char(3) not null default 'ZAR' check (currency ~ '^[A-Z]{3}$'),
  preferred       boolean not null default false,
  created_at      timestamptz not null default now(),
  created_by      uuid references auth.users (id) default auth.uid(),
  updated_at      timestamptz not null default now(),
  unique (supplier_id, product_id)
);

create index supplier_products_product_idx on public.supplier_products (product_id);
create unique index supplier_products_one_preferred on public.supplier_products (product_id) where preferred;

create trigger supplier_products_updated_at before update on public.supplier_products
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Product photos (files live in the product-images storage bucket)
-- ---------------------------------------------------------------------------

create table public.product_images (
  id           uuid primary key default gen_random_uuid(),
  product_id   uuid not null references public.products (id) on delete cascade,
  storage_path text not null unique check (storage_path ~ '^[0-9a-f-]{36}/[A-Za-z0-9._-]+$'),
  alt_text     text check (length(alt_text) <= 200),
  sort_order   integer not null default 0,
  created_at   timestamptz not null default now(),
  created_by   uuid references auth.users (id) default auth.uid()
);

create index product_images_product_idx on public.product_images (product_id, sort_order);

-- ---------------------------------------------------------------------------
-- One row per product for list screens: category path, the markup and duty that apply,
-- partner names, and the first photo.
-- ---------------------------------------------------------------------------

create view public.product_list
with (security_invoker = true) as
select
  p.id, p.sku, p.barcode, p.name, p.slug, p.brand, p.status, p.web_visible, p.reorder_level,
  p.category_id, ct.path as category_path, ct.ancestor_ids as category_ancestor_ids,
  p.markup_pct, coalesce(p.markup_pct, ct.effective_markup_pct) as effective_markup_pct,
  p.duty_pct, coalesce(p.duty_pct, ct.effective_duty_pct) as effective_duty_pct,
  coalesce(sp.partner_names, '{}') as partner_names,
  img.storage_path as cover_image_path,
  p.created_at, p.updated_at
from public.products p
join public.category_tree ct on ct.id = p.category_id
left join lateral (
  select array_agg(s.name order by x.preferred desc, s.name) as partner_names
  from public.supplier_products x join public.suppliers s on s.id = x.supplier_id
  where x.product_id = p.id
) sp on true
left join lateral (
  select i.storage_path from public.product_images i
  where i.product_id = p.id order by i.sort_order, i.created_at limit 1
) img on true;

-- ---------------------------------------------------------------------------
-- Audit
-- ---------------------------------------------------------------------------

create trigger audit_categories after insert or update or delete on public.categories
  for each row execute function public.audit_row('id');
create trigger audit_suppliers after insert or update or delete on public.suppliers
  for each row execute function public.audit_row('id');
create trigger audit_products after insert or update or delete on public.products
  for each row execute function public.audit_row('id');
create trigger audit_supplier_products after insert or update or delete on public.supplier_products
  for each row execute function public.audit_row('id');
create trigger audit_product_images after insert or update or delete on public.product_images
  for each row execute function public.audit_row('id');

revoke execute on function public.check_category_tree() from public, anon, authenticated;
revoke execute on function public.products_before_write() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Row-level security: any signed-in person reads; owner and managers change.
-- ---------------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array['categories', 'suppliers', 'products', 'supplier_products', 'product_images'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format(
      'create policy "%s: signed-in read" on public.%I for select to authenticated using (true)', t, t);
    execute format(
      'create policy "%s: editors insert" on public.%I for insert to authenticated
         with check ((select private.has_role(array[''owner'', ''manager'']::public.app_role[])))', t, t);
    execute format(
      'create policy "%s: editors update" on public.%I for update to authenticated
         using ((select private.has_role(array[''owner'', ''manager'']::public.app_role[])))
         with check ((select private.has_role(array[''owner'', ''manager'']::public.app_role[])))', t, t);
    execute format(
      'create policy "%s: editors delete" on public.%I for delete to authenticated
         using ((select private.has_role(array[''owner'', ''manager'']::public.app_role[])))', t, t);
  end loop;
end $$;

revoke all on public.category_tree, public.product_list from anon;
revoke all on sequence public.product_sku_seq from anon;
grant usage on sequence public.product_sku_seq to authenticated;

-- ---------------------------------------------------------------------------
-- Photo storage. Product photos aren't secret and the website will show them, so the bucket
-- is publicly readable by link. Only the owner and managers can upload, replace or remove,
-- and only images up to 5 MB.
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Storage needs select as well as delete to remove a file.
create policy "product images: editors list" on storage.objects
  for select to authenticated
  using (bucket_id = 'product-images'
         and (select private.has_role(array['owner', 'manager']::public.app_role[])));
create policy "product images: editors upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'product-images'
              and (select private.has_role(array['owner', 'manager']::public.app_role[])));
create policy "product images: editors replace" on storage.objects
  for update to authenticated
  using (bucket_id = 'product-images'
         and (select private.has_role(array['owner', 'manager']::public.app_role[])))
  with check (bucket_id = 'product-images'
              and (select private.has_role(array['owner', 'manager']::public.app_role[])));
create policy "product images: editors remove" on storage.objects
  for delete to authenticated
  using (bucket_id = 'product-images'
         and (select private.has_role(array['owner', 'manager']::public.app_role[])));
