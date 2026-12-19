import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import { Panel } from "@/components/ui";
import { todayInSA } from "@/lib/documents";
import { isUuid } from "@/lib/forms";
import { date, rand } from "@/lib/money";
import { loadStockPicks } from "@/lib/productPicks";
import { createClient } from "@/lib/supabase/server";
import { AdjustForm } from "./AdjustForm";

export const metadata: Metadata = { title: "Adjust stock" };

export default async function AdjustPage({ searchParams }: { searchParams: Promise<{ product?: string }> }) {
  const { product } = await searchParams;
  const supabase = await createClient();
  const [products, { data: reasons }, { data: recent }] = await Promise.all([
    loadStockPicks(supabase),
    supabase.from("adjustment_reasons").select("id, name, direction").eq("active", true).order("sort_order").order("name"),
    supabase.from("adjustment_list").select("*").order("created_at", { ascending: false }).limit(30),
  ]);
  return (
    <>
      <Link href="/stock" className="text-sm text-muted hover:text-strong">← Stock on hand</Link>
      <PageHeader title="Adjust stock" intro="For anything that isn't a sale or a delivery: damaged, lost, given away, returned or found. Each one is kept on record." />
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Panel title="New adjustment">
          <AdjustForm products={products} reasons={reasons ?? []} today={todayInSA()} initialProduct={isUuid(product) ? product : undefined} />
          <p className="text-xs text-faint">You can change the list of reasons in Settings.</p>
        </Panel>
        <Panel title="Recent adjustments">
          {recent?.length ? (
            <ul className="flex flex-col divide-y divide-line text-sm">
              {recent.map((a) => (
                <li key={a.id} className="flex items-start justify-between gap-3 py-2.5">
                  <div>
                    <Link href={`/products/${a.product_id}`} className="font-semibold text-strong hover:underline">{a.product_name}</Link>
                    <p className="text-xs text-faint">{date(a.adjusted_on)} · {a.reason_name}{a.note ? ` · ${a.note}` : ""}</p>
                  </div>
                  <div className="text-right">
                    <p className={"font-semibold " + (Number(a.qty) < 0 ? "text-neg" : "text-acct")}>{Number(a.qty) > 0 ? "+" : ""}{a.qty}</p>
                    <p className="text-xs text-faint">{rand(a.value)}</p>
                  </div>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-faint">None yet.</p>}
        </Panel>
      </div>
    </>
  );
}
