import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import { Badge, Panel } from "@/components/ui";
import { date } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";
import { loadCategoryChoices } from "../../products/categories";
import { StartCount } from "./StartCount";

export const metadata: Metadata = { title: "Stock takes" };

const STATUS = { open: { label: "Open", tone: "accent" }, posted: { label: "Posted", tone: "neutral" }, cancelled: { label: "Cancelled", tone: "neutral" } } as const;

export default async function CountsPage() {
  const supabase = await createClient();
  const [{ data: counts }, categories] = await Promise.all([
    supabase.from("stock_counts").select("*").order("started_at", { ascending: false }).limit(50),
    loadCategoryChoices(supabase),
  ]);
  const open = (counts ?? []).find((c) => c.status === "open");
  return (
    <>
      <Link href="/stock" className="text-sm text-muted hover:text-strong">← Stock on hand</Link>
      <PageHeader title="Stock takes" intro="Count what's on the shelf. The system shows the differences, and posting fixes the quantities in one go." />
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Panel title={open ? "A stock take is open" : "Start a stock take"}>
          {open ? (
            <p className="text-sm text-muted">Finish or cancel <Link href={`/stock/counts/${open.id}`} className="font-medium text-acct hover:underline">{open.reference} ({open.scope_label})</Link> before starting another.</p>
          ) : <StartCount categories={categories} />}
        </Panel>
        <Panel title="History">
          {counts?.length ? (
            <ul className="flex flex-col divide-y divide-line text-sm">
              {counts.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div>
                    <Link href={`/stock/counts/${c.id}`} className="font-semibold text-strong hover:underline">{c.reference}</Link>
                    <p className="text-xs text-faint">{c.scope_label} · {c.status === "posted" ? `counted ${date(c.counted_on)}` : `started ${date(c.started_at)}`}{c.note ? ` · ${c.note}` : ""}</p>
                  </div>
                  <Badge tone={STATUS[c.status].tone}>{STATUS[c.status].label}</Badge>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-faint">No stock takes yet.</p>}
        </Panel>
      </div>
    </>
  );
}
