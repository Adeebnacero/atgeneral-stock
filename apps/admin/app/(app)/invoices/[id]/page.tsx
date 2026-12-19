import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/PageHeader";
import { emailConfigured } from "@/lib/email";
import { docTitle, suggestedPrice, todayInSA } from "@/lib/documents";
import { isUuid } from "@/lib/forms";
import { date, rand } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";
import { DocStatus } from "../DocStatus";
import { DraftEditor, type ProductPick } from "./DraftEditor";
import { IssuedActions } from "./IssuedActions";

export const metadata: Metadata = { title: "Invoice" };

export default async function DocumentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  const [{ data: doc }, { data: lines }, { data: summary }, { data: biz }] = await Promise.all([
    supabase.from("documents").select("*").eq("id", id).maybeSingle(),
    supabase.from("document_lines").select("*").eq("document_id", id).order("sort_order"),
    supabase.from("document_list").select("total, overdue").eq("id", id).maybeSingle(),
    supabase.from("business_profile").select("trading_name").maybeSingle(),
  ]);
  if (!doc) notFound();
  const title = docTitle(doc.kind);
  const back = <Link href={`/invoices?kind=${doc.kind}`} className="text-sm text-muted hover:text-strong">← All {title.toLowerCase()}s</Link>;

  if (doc.status === "draft") {
    const [{ data: customers }, { data: products }, { data: stock }] = await Promise.all([
      supabase.from("customers").select("*").eq("active", true).order("name"),
      supabase.from("product_list").select("id, sku, name, effective_markup_pct").eq("status", "active").order("name"),
      supabase.from("product_stock").select("product_id, on_hand, avg_cost, last_unit_cost"),
    ]);
    const stockBy = new Map((stock ?? []).map((s) => [s.product_id, s]));
    const picks: ProductPick[] = (products ?? []).map((p) => {
      const st = stockBy.get(p.id!);
      const price = suggestedPrice(st?.avg_cost ?? null, st?.last_unit_cost ?? null, p.effective_markup_pct);
      return {
        id: p.id!, name: p.name!, onHand: st?.on_hand ?? 0, price,
        label: `${p.name} · ${p.sku}${price !== null ? ` · ${rand(price)}` : ""}${st?.on_hand ? ` · ${st.on_hand} in stock` : ""}`,
      };
    });
    return (
      <>
        {back}
        <PageHeader title={`Draft ${title.toLowerCase()}`} intro="Drafts can be changed freely. Issue it to give it a number.">
          <div className="flex items-center gap-3">
            <a href={`/invoices/${doc.id}/pdf`} target="_blank" rel="noopener" className="text-sm font-medium text-acct hover:underline">Preview PDF (last save)</a>
            <DocStatus status={doc.status} kind={doc.kind} />
          </div>
        </PageHeader>
        <DraftEditor key={doc.updated_at} doc={doc} initialLines={lines ?? []} customers={customers ?? []} products={picks} />
      </>
    );
  }

  let stock: { saleId: string | null; saleRef: string | null; productLines: number; channels: { id: string; name: string }[] } | undefined;
  if (doc.kind === "invoice" && ["issued", "paid"].includes(doc.status)) {
    const [{ data: sale }, { data: channels }] = await Promise.all([
      supabase.from("sales").select("id, reference").eq("document_id", doc.id).eq("status", "recorded").maybeSingle(),
      supabase.from("sales_channels").select("id, name").eq("active", true).order("sort_order").order("name"),
    ]);
    stock = { saleId: sale?.id ?? null, saleRef: sale?.reference ?? null, productLines: (lines ?? []).filter((l) => l.product_id).length, channels: channels ?? [] };
  }

  return (
    <>
      {back}
      <PageHeader title={`${title} ${doc.number}`} intro={`${doc.bill_to_name ?? ""} · ${rand(summary?.total)} · ${date(doc.issue_date)}${doc.status === "paid" ? ` · paid ${date(doc.paid_on)}` : doc.due_date ? ` · ${doc.kind === "quote" ? "valid until" : "due"} ${date(doc.due_date)}` : ""}`}>
        <DocStatus status={doc.status} kind={doc.kind} overdue={summary?.overdue} />
      </PageHeader>
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <iframe src={`/invoices/${doc.id}/pdf#view=FitH`} title={`${title} ${doc.number}`} className="h-[80vh] min-h-[560px] w-full rounded-xl border border-line bg-white" />
        <IssuedActions doc={doc} total={rand(summary?.total)} emailReady={emailConfigured()} bizName={biz?.trading_name ?? "ATGeneral"} today={todayInSA()} stock={stock} />
      </div>
    </>
  );
}
