import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import { Badge, EmptyState, Panel, buttonClass, inputClass, pct } from "@/components/ui";
import { isUuid } from "@/lib/forms";
import { productImageUrl } from "@/lib/images";
import { createClient } from "@/lib/supabase/server";
import { loadCategoryChoices } from "./categories";

export const metadata: Metadata = { title: "Products" };

export default async function ProductsPage({ searchParams }: {
  searchParams: Promise<{ q?: string; category?: string; show?: string }>;
}) {
  const { q = "", category = "", show = "active" } = await searchParams;
  const supabase = await createClient();

  let query = supabase.from("product_list").select("*").order("name").limit(500);
  if (show !== "all") query = query.eq("status", show === "archived" ? "archived" : "active");
  if (isUuid(category)) query = query.contains("category_ancestor_ids", [category]);
  const term = q.trim().replace(/[%,()]/g, " ");
  if (term) query = query.or(`name.ilike.%${term}%,sku.ilike.%${term}%,barcode.ilike.%${term}%,brand.ilike.%${term}%`);

  const [{ data: products }, categories, { count: total }, { data: stock }] = await Promise.all([
    query,
    loadCategoryChoices(supabase),
    supabase.from("products").select("id", { count: "exact", head: true }),
    supabase.from("product_stock").select("product_id, on_hand, has_history"),
  ]);
  const stockBy = new Map((stock ?? []).map((s) => [s.product_id, s]));
  const filtered = !!(term || isUuid(category) || show !== "active");

  return (
    <>
      <PageHeader title="Products" intro="Everything you stock. Search by name, SKU, barcode or brand.">
        <Link href="/products/new" className={buttonClass.primary}>+ Add product</Link>
      </PageHeader>

      {total ? (
        <form className="flex flex-wrap gap-2" role="search">
          <input name="q" defaultValue={q} placeholder="Search products" aria-label="Search products" className={inputClass + " max-w-xs"} />
          <select name="category" defaultValue={category} aria-label="Category" className={inputClass + " w-auto max-w-xs"}>
            <option value="">All categories</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.path}</option>)}
          </select>
          <select name="show" defaultValue={show} aria-label="Show" className={inputClass + " w-auto"}>
            <option value="active">Active</option>
            <option value="archived">Archived</option>
            <option value="all">All</option>
          </select>
          <button className={buttonClass.secondary}>Filter</button>
          {filtered ? <Link href="/products" className="min-h-11 content-center px-2 text-sm text-muted hover:text-strong">Clear</Link> : null}
        </form>
      ) : null}

      <Panel>
        {products && products.length ? (
          <div className="-mx-5 overflow-x-auto sm:-mx-6">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs font-semibold tracking-wide text-faint uppercase">
                  <th className="px-5 py-2.5 sm:px-6">Product</th>
                  <th className="px-3 py-2.5">Category</th>
                  <th className="px-3 py-2.5">Stock partner</th>
                  <th className="px-3 py-2.5 text-right">Markup</th>
                  <th className="px-3 py-2.5 text-right">Duty</th>
                  <th className="px-5 py-2.5 text-right sm:px-6">On hand</th>
                </tr>
              </thead>
              <tbody>
                {products.map((p) => (
                  <tr key={p.id} className="border-b border-line last:border-b-0 hover:bg-hover">
                    <td className="px-5 py-2.5 sm:px-6">
                      <Link href={`/products/${p.id}`} className="flex items-center gap-3">
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-md bg-btn">
                          {p.cover_image_path ? (
                            // eslint-disable-next-line @next/next/no-img-element -- photos come straight from storage, already resized
                            <img src={productImageUrl(p.cover_image_path)} alt="" className="h-full w-full object-cover" loading="lazy" />
                          ) : <span aria-hidden="true" className="text-xs text-faint">—</span>}
                        </span>
                        <span className="flex flex-col">
                          <span className="font-semibold text-strong hover:underline">{p.name}</span>
                          <span className="font-mono text-xs text-faint">
                            {p.sku}{p.brand ? <span className="font-sans"> · {p.brand}</span> : null}
                            {p.status === "archived" ? <span className="font-sans"> · archived</span> : null}
                          </span>
                        </span>
                      </Link>
                    </td>
                    <td className="px-3 py-2.5 text-muted">{p.category_path}</td>
                    <td className="px-3 py-2.5">
                      {p.partner_names?.length ? (
                        <span className="text-fg">{p.partner_names[0]}{p.partner_names.length > 1 ? <span className="text-faint"> +{p.partner_names.length - 1}</span> : null}</span>
                      ) : <Badge tone="warn">None</Badge>}
                    </td>
                    <td className="px-3 py-2.5 text-right">{p.markup_pct !== null ? <strong className="text-strong">{pct(p.markup_pct)}</strong> : <span className="text-muted">{pct(p.effective_markup_pct)}</span>}</td>
                    <td className="px-3 py-2.5 text-right">{p.duty_pct !== null ? <strong className="text-strong">{pct(p.duty_pct)}</strong> : <span className="text-muted">{pct(p.effective_duty_pct)}</span>}</td>
                    <td className="px-5 py-2.5 text-right sm:px-6">
                      {(() => {
                        const st = stockBy.get(p.id!);
                        if (!st?.has_history) return <span className="text-faint">—</span>;
                        const low = (st.on_hand ?? 0) <= (p.reorder_level ?? 0);
                        return <span className={low ? "font-semibold text-warn" : "font-semibold text-strong"} title={`Reorder at ${p.reorder_level}`}>{st.on_hand}</span>;
                      })()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="px-5 pt-3 text-xs text-faint sm:px-6">Bold markup or duty is set on the product itself; the rest come from its category.</p>
          </div>
        ) : filtered ? (
          <p className="text-sm text-faint">No products match.</p>
        ) : categories.length === 0 ? (
          <EmptyState title="Start with categories" href="/categories" cta="Set up categories">
            Every product sits in a category, which sets its markup and customs duty. Add those first, then your products.
          </EmptyState>
        ) : (
          <EmptyState title="No products yet" href="/products/new" cta="Add your first product">
            The system makes the SKU for you. Add photos and stock partners after saving.
          </EmptyState>
        )}
      </Panel>
    </>
  );
}
