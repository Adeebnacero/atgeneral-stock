import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import { EditOpeningStock } from "@/components/EditOpeningStock";
import { EmptyState, Panel, buttonClass } from "@/components/ui";
import { date, rand } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Cost & import" };

type Latest = {
  qty: number; goods: number; duty: number; vat: number; fees: number; unit: number;
  ref: string; shipmentId: string; on: string | null;
};

export default async function CostPage() {
  const supabase = await createClient();
  const [{ data: products }, { data: stock }, { data: costed }, { data: sources }] = await Promise.all([
    supabase.from("product_list").select("id, sku, name, category_path, status").order("name"),
    supabase.from("product_stock").select("*"),
    supabase.from("shipment_lines")
      .select("product_id, qty, customs_value_zar, duty_zar, import_vat_zar, charges_zar, landed_unit_cost, shipment:shipments!inner(id, reference, received_on, vat_in_cost, status)")
      .eq("shipment.status", "received"),
    supabase.from("stock_movements").select("product_id, source_type"),
  ]);
  // Opening stock can be edited here until stock has come in or gone out any other way.
  const otherHistory = new Set((sources ?? []).filter((m) => m.source_type !== "opening").map((m) => m.product_id));

  const stockBy = new Map((stock ?? []).map((s) => [s.product_id, s]));
  const latestBy = new Map<string, Latest>();
  for (const l of costed ?? []) {
    if (!l.shipment || l.landed_unit_cost === null) continue;
    const prev = latestBy.get(l.product_id);
    if (prev && (prev.on ?? "") >= (l.shipment.received_on ?? "")) continue;
    latestBy.set(l.product_id, {
      qty: l.qty, goods: Number(l.customs_value_zar) / l.qty, duty: Number(l.duty_zar) / l.qty,
      vat: l.shipment.vat_in_cost ? Number(l.import_vat_zar) / l.qty : 0, fees: Number(l.charges_zar) / l.qty,
      unit: Number(l.landed_unit_cost), ref: l.shipment.reference, shipmentId: l.shipment.id, on: l.shipment.received_on,
    });
  }
  const rows = (products ?? []).filter((p) => stockBy.get(p.id!)?.has_history);
  const totalValue = rows.reduce((a, p) => a + Number(stockBy.get(p.id!)?.stock_value ?? 0), 0);
  const totalUnits = rows.reduce((a, p) => a + Number(stockBy.get(p.id!)?.on_hand ?? 0), 0);

  return (
    <>
      <PageHeader title="Cost & import" intro="What your stock cost to get onto the shelf: supplier price in Rand, plus customs duty, import VAT and fees.">
        <div className="flex flex-wrap gap-2">
          <Link href="/stock/opening" className={buttonClass.secondary}>Opening stock</Link>
          <Link href="/shipments/new" className={buttonClass.primary}>+ New shipment</Link>
        </div>
      </PageHeader>

      <div className="grid gap-4 sm:grid-cols-3">
        <Panel><p className="text-xs font-semibold tracking-wide text-faint uppercase">Stock value at cost</p><p className="font-display text-3xl font-bold text-strong">{rand(totalValue)}</p></Panel>
        <Panel><p className="text-xs font-semibold tracking-wide text-faint uppercase">Units on hand</p><p className="font-display text-3xl font-bold text-strong">{totalUnits.toLocaleString("en-ZA")}</p></Panel>
        <Panel><p className="text-xs font-semibold tracking-wide text-faint uppercase">Products in stock</p><p className="font-display text-3xl font-bold text-strong">{rows.filter((p) => (stockBy.get(p.id!)?.on_hand ?? 0) > 0).length}</p></Panel>
      </div>

      <Panel title="Cost per product" intro="Average cost is what the system uses for stock value and pricing. The breakdown is from the most recent shipment. Opening stock can be edited until new stock is received; shipment costs are changed by reversing the shipment.">
        {rows.length ? (
          <div className="-mx-5 overflow-x-auto sm:-mx-6">
            <table className="w-full min-w-[900px] text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs font-semibold tracking-wide text-faint uppercase">
                  <th className="px-5 py-2.5 sm:px-6">Product</th>
                  <th className="px-3 py-2.5 text-right">On hand</th>
                  <th className="px-3 py-2.5 text-right">Average cost</th>
                  <th className="px-3 py-2.5 text-right">Stock value</th>
                  <th className="px-3 py-2.5 text-right">Last: goods</th>
                  <th className="px-3 py-2.5 text-right">Duty</th>
                  <th className="px-3 py-2.5 text-right">Import VAT</th>
                  <th className="px-3 py-2.5 text-right">Fees</th>
                  <th className="px-3 py-2.5 text-right">Landed</th>
                  <th className="px-5 py-2.5 text-right sm:px-6"><span className="sr-only">Edit</span></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => {
                  const s = stockBy.get(p.id!);
                  const l = latestBy.get(p.id!);
                  return (
                    <tr key={p.id} className="border-b border-line last:border-b-0 hover:bg-hover">
                      <td className="px-5 py-2.5 sm:px-6">
                        <Link href={`/products/${p.id}`} className="font-medium text-strong hover:underline">{p.name}</Link>
                        <div className="text-xs text-faint"><span className="font-mono">{p.sku}</span>{l ? <> · <Link href={`/shipments/${l.shipmentId}`} className="hover:underline">{l.ref}</Link>, {date(l.on)}</> : " · opening stock"}</div>
                      </td>
                      <td className="px-3 py-2.5 text-right">{s?.on_hand ?? 0}</td>
                      <td className="px-3 py-2.5 text-right font-semibold text-strong">{s && s.on_hand ? rand(s.avg_cost) : <span className="font-normal text-faint">{rand(s?.last_unit_cost)}</span>}</td>
                      <td className="px-3 py-2.5 text-right">{rand(s?.stock_value)}</td>
                      <td className="px-3 py-2.5 text-right text-muted">{l ? rand(l.goods) : "—"}</td>
                      <td className="px-3 py-2.5 text-right text-muted">{l ? rand(l.duty) : "—"}</td>
                      <td className="px-3 py-2.5 text-right text-muted">{l ? rand(l.vat) : "—"}</td>
                      <td className="px-3 py-2.5 text-right text-muted">{l ? rand(l.fees) : "—"}</td>
                      <td className="px-3 py-2.5 text-right">{l ? rand(l.unit) : "—"}</td>
                      <td className="px-5 py-2.5 text-right align-top sm:px-6">
                        {!otherHistory.has(p.id!) ? (
                          <EditOpeningStock productId={p.id!} name={p.name!} qty={s?.on_hand ?? 0} cost={Number(s?.on_hand ? s.avg_cost : s?.last_unit_cost ?? 0)} />
                        ) : l ? (
                          <Link href={`/shipments/${l.shipmentId}`} className="text-xs text-faint hover:underline" title="Reverse the shipment to change its costs">Via shipment</Link>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState title="No costed stock yet">
            Load what&apos;s already on your shelves under <Link href="/stock/opening" className="text-acct hover:underline">Opening stock</Link>, and receive new stock through <Link href="/shipments" className="text-acct hover:underline">Shipments</Link>.
          </EmptyState>
        )}
      </Panel>
    </>
  );
}
