import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import { EmptyState, Panel, buttonClass, inputClass, pct } from "@/components/ui";
import { isUuid } from "@/lib/forms";
import { currentRole } from "@/lib/role";
import { createClient } from "@/lib/supabase/server";
import { loadCategoryChoices } from "../products/categories";
import { PricingTable, type PricingRow } from "./PricingTable";

export const metadata: Metadata = { title: "Pricing" };

const SHOW = {
  all: "Every product",
  review: "Needs a look",
  below: "Below minimum margin",
  noprice: "No price yet",
} as const;

export default async function PricingPage({ searchParams }: { searchParams: Promise<{ q?: string; category?: string; show?: string }> }) {
  const { q = "", category = "", show: showParam = "all" } = await searchParams;
  const show = (showParam in SHOW ? showParam : "all") as keyof typeof SHOW;
  const supabase = await createClient();
  let query = supabase.from("product_pricing_list").select("*").eq("status", "active").order("name").limit(1000);
  if (isUuid(category)) query = query.contains("category_ancestor_ids", [category]);
  const term = q.trim().replace(/[%,()]/g, " ");
  if (term) query = query.or(`name.ilike.%${term}%,sku.ilike.%${term}%`);
  const [{ data }, categories, { data: settings }, role, { data: tops }] = await Promise.all([
    query,
    loadCategoryChoices(supabase),
    supabase.from("current_business_settings").select("min_margin_pct, rounding_rule").maybeSingle(),
    currentRole(supabase),
    supabase.from("category_tree").select("id, name, effective_markup_pct, depth").eq("depth", 0).order("sort_key"),
  ]);
  const all = data ?? [];
  const counts = {
    review: all.filter((r) => r.review_reason).length,
    below: all.filter((r) => r.below_margin).length,
    noprice: all.filter((r) => r.sell_price === null).length,
  };
  const rows: PricingRow[] = all
    .filter((r) => show === "all" || (show === "review" ? !!r.review_reason : show === "below" ? r.below_margin : r.sell_price === null))
    .map((r) => ({
      id: r.product_id!, name: r.name!, sku: r.sku!, category: r.category_path ?? "",
      landedCost: r.landed_cost, pricingCost: r.pricing_cost, costIsCustom: r.cost_override !== null,
      markup: r.markup_pct, markupIsCustom: !!r.markup_is_custom, recommended: r.recommended_price, price: r.sell_price,
      margin: r.margin_pct, minMargin: r.effective_min_margin_pct, review: r.review_reason, below: !!r.below_margin,
    }));
  const filtered = !!(term || isUuid(category) || show !== "all");
  const rounding = settings?.rounding_rule === "none" ? "rounded up to the cent" : "rounded up to the next R x9.99";

  return (
    <>
      <PageHeader title="Pricing" intro={`Recommended price = cost × (1 + markup), ${rounding}. Prices never change by themselves: when the recommended price moves, the product is flagged for you to approve.`}>
        <Link href="/categories" className={buttonClass.secondary}>Category markups</Link>
      </PageHeader>

      <div className="grid gap-4 sm:grid-cols-3">
        <Panel>
          <p className="text-xs font-semibold tracking-wide text-faint uppercase">Needs a look</p>
          <p className={"font-display text-3xl font-bold " + (counts.review ? "text-warn" : "text-strong")}>{counts.review}</p>
          <Link href="/pricing?show=review" className="text-xs text-acct hover:underline">Cost or markup changed, or no price yet</Link>
        </Panel>
        <Panel>
          <p className="text-xs font-semibold tracking-wide text-faint uppercase">Below minimum margin</p>
          <p className={"font-display text-3xl font-bold " + (counts.below ? "text-warn" : "text-strong")}>{counts.below}</p>
          <Link href="/pricing?show=below" className="text-xs text-acct hover:underline">Default minimum {pct(settings?.min_margin_pct)}, or the product&apos;s own</Link>
        </Panel>
        <Panel>
          <p className="text-xs font-semibold tracking-wide text-faint uppercase">Category markups</p>
          <p className="text-sm text-fg2">
            {(tops ?? []).length ? (tops ?? []).map((t) => `${t.name} ${pct(t.effective_markup_pct)}`).join(" · ") : "No categories yet"}
          </p>
          <p className="text-xs text-faint">Change a product&apos;s own markup on its page.</p>
        </Panel>
      </div>

      <form className="flex flex-wrap gap-2" role="search">
        <input name="q" defaultValue={q} placeholder="Name or SKU" aria-label="Search" className={inputClass + " max-w-xs"} />
        <select name="category" defaultValue={category} aria-label="Category" className={inputClass + " w-auto max-w-xs"}>
          <option value="">All categories</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.path}</option>)}
        </select>
        <select name="show" defaultValue={show} aria-label="Show" className={inputClass + " w-auto"}>
          {Object.entries(SHOW).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <button className={buttonClass.secondary}>Filter</button>
      </form>

      <Panel>
        {rows.length ? (
          <PricingTable rows={rows} canEdit={role === "owner"} />
        ) : filtered ? (
          <p className="text-sm text-faint">{show === "review" && !term && !isUuid(category) ? "Nothing to look at. Every price is up to date." : "Nothing matches."}</p>
        ) : (
          <EmptyState title="No products yet" href="/products/new" cta="Add a product">Add products and load their stock, then set prices here.</EmptyState>
        )}
        <p className="text-xs text-faint">
          Cost is the landed cost (the higher of average cost and the latest shipment&apos;s cost) unless you set your own on the product page.
          {role === "owner" ? "" : " Only the owner can change prices."}
        </p>
      </Panel>
    </>
  );
}
