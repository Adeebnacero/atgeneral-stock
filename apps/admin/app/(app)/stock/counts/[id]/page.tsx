import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/PageHeader";
import { Badge } from "@/components/ui";
import { todayInSA } from "@/lib/documents";
import { isUuid } from "@/lib/forms";
import { date } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";
import { CountSheet } from "./CountSheet";

export const metadata: Metadata = { title: "Stock take" };

export default async function CountPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  const [{ data: count }, { data: lines }, { data: stock }] = await Promise.all([
    supabase.from("stock_counts").select("*").eq("id", id).maybeSingle(),
    supabase.from("stock_count_lines").select("id, product_id, expected, counted, products(name, sku)").eq("count_id", id),
    supabase.from("product_stock").select("product_id, on_hand, avg_cost"),
  ]);
  if (!count) notFound();
  const stockBy = new Map((stock ?? []).map((s) => [s.product_id, s]));
  const rows = (lines ?? [])
    .map((l) => ({
      id: l.id, productId: l.product_id, name: l.products?.name ?? "", sku: l.products?.sku ?? "",
      // While open, compare with what the system has right now; once posted, with what it had at posting.
      system: count.status === "open" ? (stockBy.get(l.product_id)?.on_hand ?? 0) : l.expected,
      avgCost: Number(stockBy.get(l.product_id)?.avg_cost ?? 0),
      counted: l.counted,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const intro = count.status === "posted" ? `${count.scope_label} · counted ${date(count.counted_on)}` : `${count.scope_label} · started ${date(count.started_at)}`;

  return (
    <>
      <Link href="/stock/counts" className="text-sm text-muted hover:text-strong">← Stock takes</Link>
      <PageHeader title={`Stock take ${count.reference}`} intro={intro + (count.note ? ` · ${count.note}` : "")}>
        <Badge tone={count.status === "open" ? "accent" : "neutral"}>{count.status === "open" ? "Open" : count.status === "posted" ? "Posted" : "Cancelled"}</Badge>
      </PageHeader>
      <CountSheet countId={count.id} status={count.status} rows={rows} today={todayInSA()} />
    </>
  );
}
