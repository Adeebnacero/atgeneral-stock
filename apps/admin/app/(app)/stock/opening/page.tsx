import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import { EmptyState, Panel } from "@/components/ui";
import { money } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";
import { OpeningForm } from "./OpeningForm";

export const metadata: Metadata = { title: "Opening stock" };

export default async function OpeningStockPage() {
  const supabase = await createClient();
  const [{ data: products }, { data: stock }, { data: prices }] = await Promise.all([
    supabase.from("product_list").select("id, sku, name, category_path").eq("status", "active").order("name"),
    supabase.from("product_stock").select("product_id, has_history"),
    supabase.from("supplier_products").select("product_id, last_unit_price, currency").eq("preferred", true),
  ]);
  const withHistory = new Set((stock ?? []).filter((s) => s.has_history).map((s) => s.product_id));
  const priceBy = new Map((prices ?? []).map((p) => [p.product_id, p.last_unit_price !== null ? money(p.last_unit_price, p.currency) : null]));
  const rows = (products ?? [])
    .filter((p) => !withHistory.has(p.id))
    .map((p) => ({ id: p.id!, sku: p.sku!, name: p.name!, category: p.category_path ?? "", lastPrice: priceBy.get(p.id!) ?? null }));
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Johannesburg" });

  return (
    <>
      <PageHeader
        title="Opening stock"
        intro="Load what's already on your shelves, once per product. Use what each item cost you to get here, including any duty and import VAT you paid. Leave rows blank to skip them."
      />
      <Panel>
        {rows.length ? (
          <OpeningForm rows={rows} today={today} />
        ) : (
          <EmptyState title="Nothing left to load">
            Every active product already has stock history. New stock comes in through <Link href="/shipments" className="text-acct hover:underline">Shipments</Link>.
          </EmptyState>
        )}
      </Panel>
    </>
  );
}
