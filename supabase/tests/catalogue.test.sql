-- Tests for the catalogue migration. Each block raises an exception on failure.
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000001', 'owner@example.com'),
  ('00000000-0000-0000-0000-000000000002', 'viewer@example.com');

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';

-- Category tree: inheritance, path, depth limit, loops, sibling names.
do $$
declare
  elec uuid; chargers uuid; fast uuid; deeper uuid; t record;
begin
  insert into public.categories (name, markup_pct, default_duty_pct) values ('Electronics', 40, 20) returning id into elec;
  insert into public.categories (name, parent_id) values ('Chargers', elec) returning id into chargers;
  insert into public.categories (name, parent_id, markup_pct) values ('Fast chargers', chargers, 55) returning id into fast;

  select * into t from public.category_tree where id = chargers;
  if t.effective_markup_pct <> 40 or t.effective_duty_pct <> 20 or t.depth <> 2 or t.path <> 'Electronics › Chargers' then
    raise exception 'sub-category should inherit markup and duty: %', row_to_json(t);
  end if;
  select * into t from public.category_tree where id = fast;
  if t.effective_markup_pct <> 55 or t.effective_duty_pct <> 20 or t.depth <> 3 then
    raise exception 'own markup should win over inherited: %', row_to_json(t);
  end if;

  begin
    insert into public.categories (name, parent_id) values ('Too deep', fast) returning id into deeper;
    raise exception 'a fourth level should be refused';
  exception when check_violation then null;
  end;

  begin
    update public.categories set parent_id = fast where id = elec;
    raise exception 'a loop should be refused';
  exception when check_violation then null;
  end;

  begin
    insert into public.categories (name, parent_id) values ('chargers ', elec);
    raise exception 'duplicate sibling name should be refused';
  exception when unique_violation then null;
  end;

  begin
    insert into public.categories (name) values ('No markup');
    raise exception 'top-level category without markup should be refused';
  exception when check_violation then null;
  end;
end $$;

-- Products: SKU, slug, inherited pricing, partners, delete protection.
do $$
declare
  fast uuid := (select id from public.categories where name = 'Fast chargers');
  chargers uuid := (select id from public.categories where name = 'Chargers');
  p1 uuid; p2 uuid; s1 uuid; r record;
begin
  insert into public.suppliers (name, kind, country, currency) values ('Shenzhen Volt Co', 'import', 'China', 'CNY') returning id into s1;

  begin
    insert into public.suppliers (name, kind, currency) values ('Local in dollars', 'local', 'USD');
    raise exception 'a local partner should be in Rand';
  exception when check_violation then null;
  end;

  insert into public.products (name, category_id) values ('65W USB-C Charger', fast) returning id into p1;
  insert into public.products (name, category_id, markup_pct, duty_pct, barcode) values ('Car charger', chargers, 30, 0, '6001234567890') returning id into p2;

  select * into r from public.products where id = p1;
  if r.sku !~ '^ATG-[0-9]{5}$' then raise exception 'unexpected SKU %', r.sku; end if;
  if r.slug <> '65w-usb-c-charger-' || lower(r.sku) then raise exception 'unexpected slug %', r.slug; end if;
  if (select sku from public.products where id = p2) = r.sku then raise exception 'SKUs should be unique'; end if;

  begin
    update public.products set sku = 'ATG-99999' where id = p1;
    raise exception 'SKU change should be refused';
  exception when check_violation then null;
  end;

  begin
    insert into public.products (name, category_id, barcode) values ('Dupe barcode', chargers, '6001234567890');
    raise exception 'duplicate barcode should be refused';
  exception when unique_violation then null;
  end;

  insert into public.supplier_products (supplier_id, product_id, supplier_sku, last_unit_price, currency, preferred)
  values (s1, p1, 'SZV-65', 42.5, 'CNY', true);
  insert into public.product_images (product_id, storage_path) values (p1, p1::text || '/front.webp');

  select * into r from public.product_list where id = p1;
  if r.effective_markup_pct <> 55 or r.effective_duty_pct <> 20 or r.partner_names <> array['Shenzhen Volt Co']
     or r.cover_image_path <> p1::text || '/front.webp' or r.category_path <> 'Electronics › Chargers › Fast chargers' then
    raise exception 'product_list wrong: %', row_to_json(r);
  end if;
  select * into r from public.product_list where id = p2;
  if r.effective_markup_pct <> 30 or r.effective_duty_pct <> 0 then
    raise exception 'product overrides should win: %', row_to_json(r);
  end if;

  begin
    delete from public.categories where id = fast;
    raise exception 'deleting a category that has products should be refused';
  exception when foreign_key_violation then null;
  end;

  if not exists (select 1 from public.audit_log where table_name = 'products' and action = 'INSERT') then
    raise exception 'product insert was not audited';
  end if;
end $$;

-- Viewer: reads the catalogue but can't change it, or upload photos.
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';

do $$
begin
  if (select count(*) from public.product_list) <> 2 then raise exception 'viewer should see products'; end if;

  begin
    insert into public.categories (name, markup_pct) values ('Viewer category', 10);
    raise exception 'viewer should not add categories';
  exception when insufficient_privilege then null;
  end;

  update public.products set name = 'Hacked';
  if exists (select 1 from public.products where name = 'Hacked') then raise exception 'viewer changed a product'; end if;

  delete from public.suppliers;
  if not exists (select 1 from public.suppliers) then raise exception 'viewer deleted a supplier'; end if;

  begin
    insert into storage.objects (bucket_id, name) values ('product-images', 'x/y.webp');
    raise exception 'viewer should not upload photos';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Anonymous visitors see nothing.
set local role anon;
set local request.jwt.claim.sub = '';

do $$
begin
  begin
    perform 1 from public.products;
    raise exception 'anon should not read products';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.suppliers;
    raise exception 'anon should not read stock partners';
  exception when insufficient_privilege then null;
  end;
end $$;

rollback;
select 'catalogue tests passed' as result;
