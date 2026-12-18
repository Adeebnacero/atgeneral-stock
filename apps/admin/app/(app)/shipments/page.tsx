import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import { EmptyState, Panel, buttonClass, inputClass } from "@/components/ui";
import { date, money, rand } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";
import { ShipmentStatus } from "./status";

export const metadata: Metadata = { title: "Shipments" };

export default async function ShipmentsPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const { show = "all" } = await searchParams;
  const supabase = await createClient();
  let query = supabase.from("shipment_list").select("*").order("created_at", { ascending: false }).limit(200);
  if (show === "open") query = query.eq("status", "ordered");
  if (show === "received") query = query.eq("status", "received");
  const { data: shipments } = await query;

  return (
    <>
      <PageHeader title="Shipments" intro="Each supplier invoice you buy. Add the items, what you paid in Rand and the customs bill, then receive it to add the stock at its true cost.">
        <Link href="/shipments/new" className={buttonClass.primary}>+ New shipment</Link>
      </PageHeader>
      <form className="flex flex-wrap gap-2">
        <select name="show" defaultValue={show} aria-label="Show" className={inputClass + " w-auto"}>
          <option value="all">All shipments</option>
          <option value="open">Not received yet</option>
          <option value="received">Received</option>
        </select>
        <button className={buttonClass.secondary}>Filter</button>
      </form>
      <Panel>
        {shipments && shipments.length ? (
          <div className="-mx-5 overflow-x-auto sm:-mx-6">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs font-semibold tracking-wide text-faint uppercase">
                  <th className="px-5 py-2.5 sm:px-6">Shipment</th>
                  <th className="px-3 py-2.5">Stock partner</th>
                  <th className="px-3 py-2.5 text-right">Items</th>
                  <th className="px-3 py-2.5 text-right">Invoice total</th>
                  <th className="px-3 py-2.5 text-right">Landed cost</th>
                  <th className="px-5 py-2.5 sm:px-6">Status</th>
                </tr>
              </thead>
              <tbody>
                {shipments.map((s) => (
                  <tr key={s.id} className="border-b border-line last:border-b-0 hover:bg-hover">
                    <td className="px-5 py-3 sm:px-6">
                      <Link href={`/shipments/${s.id}`} className="font-semibold text-strong hover:underline">{s.reference}</Link>
                      <div className="text-xs text-faint">{s.invoice_no ? `Invoice ${s.invoice_no} · ` : ""}{date(s.received_on ?? s.invoice_date ?? s.created_at)}</div>
                    </td>
                    <td className="px-3 py-3">{s.supplier_name}</td>
                    <td className="px-3 py-3 text-right">{s.unit_count} <span className="text-faint">({s.line_count} line{s.line_count === 1 ? "" : "s"})</span></td>
                    <td className="px-3 py-3 text-right">{money(s.foreign_total, s.currency ?? "ZAR")}</td>
                    <td className="px-3 py-3 text-right font-semibold text-strong">{s.landed_total !== null ? rand(s.landed_total) : <span className="font-normal text-faint">—</span>}</td>
                    <td className="px-5 py-3 sm:px-6"><ShipmentStatus status={s.status} isImport={s.is_import} billIn={s.duty_billed !== null && s.import_vat_billed !== null} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : show !== "all" ? (
          <p className="text-sm text-faint">No shipments match.</p>
        ) : (
          <EmptyState title="No shipments yet" href="/shipments/new" cta="Start your first shipment">
            Start one as soon as you order, so you can see what&apos;s on the way. Receive it once the goods arrive.
          </EmptyState>
        )}
      </Panel>
    </>
  );
}
