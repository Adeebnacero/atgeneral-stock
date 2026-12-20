import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/PageHeader";
import { EditOpeningStock } from "@/components/EditOpeningStock";
import { Badge, FormMessage, Panel, buttonClass } from "@/components/ui";
import { isUuid } from "@/lib/forms";
import { date, rand } from "@/lib/money";
import { currentRole } from "@/lib/role";
import { createClient } from "@/lib/supabase/server";
import { loadCategoryChoices } from "../categories";
import { ProductForm } from "../ProductForm";
import { PartnerLinks } from "./PartnerLinks";
import { PhotoManager } from "./PhotoManager";
import { PricingPanel } from "./PricingPanel";
import { ProductActions } from "./ProductActions";

export const metadata: Metadata = { title: "Product" };

const MOVE_LABEL: Record<string, string> = {
  opening: "Opening stock", receipt: "Received", receipt_reversal: "Reversed", sale: "Sale", return: "Return",
  adjustment: "Adjustment", write_off: "Write-off", count_correction: "Stock take",
};

export default async function ProductPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ created?: string }>;
}) {
  const { id } = await params;
  const { created } = await searchParams;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  const [
    { data: product }, { data: photos }, { data: links }, { data: partners }, categories, { data: stock }, { data: moves },
    { data: pricing }, { data: history }, { data: settings }, role,
  ] = await Promise.all([
    supabase.from("products").select("*").eq("id", id).maybeSingle(),
    supabase.from("product_images").select("id, storage_path").eq("product_id", id).order("sort_order").order("created_at"),
    supabase.from("supplier_products").select("id, supplier_sku, last_unit_price, currency, preferred, supplier:suppliers(id, name, kind)").eq("product_id", id).order("preferred", { ascending: false }),
    supabase.from("suppliers").select("id, name, currency").eq("active", true).order("name"),
    loadCategoryChoices(supabase),
    supabase.from("product_stock").select("*").eq("product_id", id).maybeSingle(),
    supabase.from("stock_movements").select("id, type, qty, unit_cost, occurred_on, note, source_type, source_id").eq("product_id", id).order("id", { ascending: false }).limit(15),
    supabase.from("product_pricing_list").select("*").eq("product_id", id).maybeSingle(),
    supabase.from("price_history").select("id, old_price, new_price, note, changed_at").eq("product_id", id).order("id", { ascending: false }).limit(10),
    supabase.from("current_business_settings").select("min_margin_pct, rounding_rule").maybeSingle(),
    currentRole(supabase),
  ]);
  if (!product) notFound();

  return (
    <>
      <PageHeader title={product.name} intro={`${product.sku}${product.brand ? ` · ${product.brand}` : ""}`}>
        <div className="flex items-center gap-2">
          {product.status === "archived" ? <Badge tone="warn">Archived</Badge> : null}
          <ProductActions id={product.id} name={product.name} status={product.status} />
        </div>
      </PageHeader>
      {created ? <FormMessage saved={`Product added as ${product.sku}. Add photos and stock partners below.`} /> : null}
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_420px]">
        <ProductForm key={product.updated_at} product={product} categories={categories} />
        <div className="flex flex-col gap-5">
          <Panel
            title="Stock"
            actions={moves?.length && moves.every((m) => m.source_type === "opening") ? (
              <EditOpeningStock productId={product.id} name={product.name} qty={stock?.on_hand ?? 0} cost={Number(stock?.on_hand ? stock.avg_cost : stock?.last_unit_cost ?? 0)} />
            ) : stock?.has_history ? (
              <Link href={`/stock/adjust?product=${product.id}`} className={buttonClass.link + " min-h-11 content-center"}>Adjust stock</Link>
            ) : undefined}
          >
            <div className="grid grid-cols-3 gap-3">
              <div><p className="text-xs text-faint">On hand</p><p className="font-display text-2xl font-bold text-strong">{stock?.on_hand ?? 0}</p></div>
              <div><p className="text-xs text-faint">Average cost</p><p className="font-display text-2xl font-bold text-strong">{stock?.on_hand ? rand(stock.avg_cost) : "—"}</p></div>
              <div><p className="text-xs text-faint">Stock value</p><p className="font-display text-2xl font-bold text-strong">{rand(stock?.stock_value ?? 0)}</p></div>
            </div>
            {moves?.length ? (
              <ul className="flex flex-col divide-y divide-line text-sm">
                {moves.map((m) => (
                  <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span>
                      <span className="text-muted">{date(m.occurred_on)} · </span>
                      {m.source_type === "shipment" && m.source_id ? (
                        <Link href={`/shipments/${m.source_id}`} className="text-fg hover:underline">{MOVE_LABEL[m.type] ?? m.type} {m.note}</Link>
                      ) : m.source_type === "sale" && m.source_id ? (
                        <Link href={`/sales/${m.source_id}`} className="text-fg hover:underline">{MOVE_LABEL[m.type] ?? m.type} {m.note}</Link>
                      ) : m.source_type === "count" && m.source_id ? (
                        <Link href={`/stock/counts/${m.source_id}`} className="text-fg hover:underline">{MOVE_LABEL[m.type] ?? m.type} {m.note}</Link>
                      ) : <span className="text-fg">{MOVE_LABEL[m.type] ?? m.type}{m.source_type === "manual" && m.note ? ` · ${m.note}` : ""}</span>}
                    </span>
                    <span className={m.qty > 0 ? "font-semibold text-okt" : "font-semibold text-neg"}>
                      {m.qty > 0 ? "+" : "−"}{Math.abs(m.qty)} <span className="font-normal text-faint">@ {rand(m.unit_cost)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-faint">No stock yet. Load it under <Link href="/stock/opening" className="text-acct hover:underline">Opening stock</Link> or receive a <Link href="/shipments" className="text-acct hover:underline">shipment</Link>.</p>
            )}
          </Panel>
          <Panel title="Pricing" intro="Recommended price = cost × (1 + markup), rounded. Sales and invoices start at the selling price.">
            <PricingPanel
              key={`${pricing?.sell_price}-${pricing?.cost_override}-${pricing?.min_margin_pct}-${pricing?.recommended_price}`}
              canEdit={role === "owner"}
              p={{
                productId: product.id, landedCost: pricing?.landed_cost ?? null, costOverride: pricing?.cost_override ?? null,
                markup: pricing?.markup_pct ?? null, minMargin: pricing?.min_margin_pct ?? null,
                defaultMinMargin: settings?.min_margin_pct ?? null, price: pricing?.sell_price ?? null,
                recommended: pricing?.recommended_price ?? null, review: pricing?.review_reason ?? null,
                rounding: settings?.rounding_rule === "none" ? "none" : "x9.99",
              }}
            />
            {history?.length ? (
              <div className="flex flex-col gap-1">
                <p className="text-xs font-semibold tracking-wide text-faint uppercase">Price history</p>
                <ul className="flex flex-col divide-y divide-line text-sm">
                  {history.map((h) => (
                    <li key={h.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                      <span className="text-muted">{date(h.changed_at)}{h.note ? ` · ${h.note}` : ""}</span>
                      <span className="text-fg">{h.old_price !== null ? <span className="text-faint">{rand(h.old_price)} → </span> : null}<span className="font-semibold text-strong">{rand(h.new_price)}</span></span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </Panel>
          <Panel title="Photos">
            <PhotoManager productId={product.id} photos={photos ?? []} alt={product.name} />
          </Panel>
          <Panel title="Stock partners" intro="Who you buy this from. The preferred partner is used first when you receive stock.">
            <PartnerLinks productId={product.id} links={links ?? []} partners={partners ?? []} />
          </Panel>
        </div>
      </div>
    </>
  );
}
