import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import { Badge, EmptyState, Panel, buttonClass, inputClass } from "@/components/ui";
import { isUuid } from "@/lib/forms";
import { rand } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";
import { loadCategoryChoices } from "../products/categories";

export const metadata: Metadata = { title: "Stock on hand" };

export default async function StockPage({ searchParams }: { searchParams: Promise<{ q?: string; category?: string; show?: string }> }) {
  const { q = "", category = "", show = "all" } = await searchParams;
  const supabase = await createClient();
  let query = supabase.from("product_list").select("id, sku, name, category_path, reorder_level").eq("status", "active").order("name").limit(1000);
  if (isUuid(category)) query = query.contains("category_ancestor_ids", [category]);
  const term = q.trim().replace(/[%,()]/g, " ");
  if (term) query = query.or(`name.ilike.%${term}%,sku.ilike.%${term}%,barcode.ilike.%${term}%,brand.ilike.%${term}%`);
  const [{ data: products }, categories, { data: stock }, { data: low }, { data: openCount }] = await Promise.all([
    query,
    loadCategoryChoices(supabase),
    supabase.from("product_stock").select("product_id, on_hand, avg_cost, stock_value"),
    supabase.from("low_stock").select("product_id"),
    supabase.from("stock_counts").select("id, reference, scope_label").eq("status", "open").maybeSingle(),
  ]);
  const stockBy = new Map((stock ?? []).map((s) => [s.product_id, s]));
  const lowIds = new Set((low ?? []).map((l) => l.product_id));
  const rows = (products ?? []).filter((p) => show !== "low" || lowIds.has(p.id));
  const totalValue = (stock ?? []).reduce((a, s) => a + Number(s.stock_value ?? 0), 0);
  const totalUnits = (stock ?? []).reduce((a, s) => a + Number(s.on_hand ?? 0), 0);
  const filtered = !!(term || isUuid(category) || show !== "all");

  return (
    <>
      <PageHeader title="Stock on hand" intro="Quantities come from every receipt, sale, adjustment and stock take. Products at or below their reorder level are marked low.">
        <div className="flex flex-wrap gap-2">
          <Link href="/stock/adjust" className={buttonClass.secondary}>Adjust stock</Link>
          <Link href="/stock/counts" className={buttonClass.secondary}>Stock takes</Link>
          <Link href="/stock/opening" className={buttonClass.secondary}>Load opening stock</Link>
        </div>
      </PageHeader>

      {openCount ? (
        <Link href={`/stock/counts/${openCount.id}`} className="rounded-xl border border-line bg-accs px-5 py-3 text-sm font-medium text-acct hover:underline">
          Stock take {openCount.reference} ({openCount.scope_label}) is still open. Carry on counting →
        </Link>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-3">
        <Panel><p className="text-xs font-semibold tracking-wide text-faint uppercase">Stock value at cost</p><p className="font-display text-3xl font-bold text-strong">{rand(totalValue)}</p><p className="text-xs text-faint">{totalUnits} units on hand</p></Panel>
        <Panel><p className="text-xs font-semibold tracking-wide text-faint uppercase">Low or out of stock</p><p className={"font-display text-3xl font-bold " + (lowIds.size ? "text-warn" : "text-strong")}>{lowIds.size}</p><Link href="/stock?show=low" className="text-xs text-acct hover:underline">Show the list</Link></Panel>
        <Panel><p className="text-xs font-semibold tracking-wide text-faint uppercase">Products</p><p className="font-display text-3xl font-bold text-strong">{rows.length}</p><p className="text-xs text-faint">{filtered ? "Matching your filter" : "Active in your catalogue"}</p></Panel>
      </div>

      <form className="flex flex-wrap gap-2" role="search">
        <input name="q" defaultValue={q} placeholder="Name, SKU, barcode or brand" aria-label="Search" className={inputClass + " max-w-xs"} />
        <select name="category" defaultValue={category} aria-label="Category" className={inputClass + " w-auto max-w-xs"}>
          <option value="">All categories</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.path}</option>)}
        </select>
        <select name="show" defaultValue={show} aria-label="Show" className={inputClass + " w-auto"}>
          <option value="all">Everything</option>
          <option value="low">Low or out of stock</option>
        </select>
        <button className={buttonClass.secondary}>Filter</button>
      </form>

      <Panel>
        {rows.length ? (
          <div className="-mx-5 overflow-x-auto sm:-mx-6">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs font-semibold tracking-wide text-faint uppercase">
                  <th className="px-5 py-2.5 sm:px-6">Product</th>
                  <th className="px-3 py-2.5">Category</th>
                  <th className="px-3 py-2.5 text-right">On hand</th>
                  <th className="px-3 py-2.5 text-right">Reorder at</th>
                  <th className="px-3 py-2.5 text-right">Avg cost</th>
                  <th className="px-5 py-2.5 text-right sm:px-6">Value</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => {
                  const st = stockBy.get(p.id);
                  const onHand = st?.on_hand ?? 0;
                  const isLow = lowIds.has(p.id);
                  return (
                    <tr key={p.id} className="border-b border-line last:border-b-0 hover:bg-hover">
                      <td className="px-5 py-2.5 sm:px-6">
                        <Link href={`/products/${p.id}`} className="font-semibold text-strong hover:underline">{p.name}</Link>
                        <div className="text-xs text-faint">{p.sku}</div>
                      </td>
                      <td className="px-3 py-2.5 text-muted">{p.category_path}</td>
                      <td className="px-3 py-2.5 text-right">
                        <span className={isLow ? "font-semibold text-warn" : "font-semibold text-strong"}>{onHand}</span>
                        {isLow ? <span className="ml-2"><Badge tone="warn">{onHand === 0 ? "Out" : "Low"}</Badge></span> : null}
                      </td>
                      <td className="px-3 py-2.5 text-right text-muted">{p.reorder_level || "—"}</td>
                      <td className="px-3 py-2.5 text-right text-muted">{onHand ? rand(st?.avg_cost) : "—"}</td>
                      <td className="px-5 py-2.5 text-right sm:px-6">{onHand ? rand(st?.stock_value) : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : filtered ? <p className="text-sm text-faint">{show === "low" && !term && !isUuid(category) ? "Nothing is low. Everything is above its reorder level." : "Nothing matches."}</p> : (
          <EmptyState title="No products yet" href="/products/new" cta="Add a product">Add products first, then load the stock you already have.</EmptyState>
        )}
        <p className="text-xs text-faint">Set a reorder level on each product (Products → edit) to be warned before it runs out. Products with no level are flagged only when they reach zero.</p>
      </Panel>
    </>
  );
}
