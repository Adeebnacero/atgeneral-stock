import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/PageHeader";
import { Panel, pct } from "@/components/ui";
import { isUuid } from "@/lib/forms";
import { date, money, rand } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";
import { ShipmentStatus } from "../status";
import { AddLineForm, type ProductOption } from "./AddLineForm";
import { DetailsForm } from "./DetailsForm";
import { ReceivePanel } from "./ReceivePanel";
import { RemoveLine } from "./RemoveLine";
import { ShipmentActions } from "./ShipmentActions";

export const metadata: Metadata = { title: "Shipment" };

const th = "px-3 py-2.5 text-right";

export default async function ShipmentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  const { data: shipment } = await supabase.from("shipments").select("*, supplier:suppliers(id, name)").eq("id", id).maybeSingle();
  if (!shipment) notFound();

  const [{ data: lines }, { data: costing }, { data: products }, { data: lastPrices }] = await Promise.all([
    supabase.from("shipment_lines").select("*, product:products(id, sku, name)").eq("shipment_id", id).order("created_at").order("id"),
    supabase.rpc("shipment_costing", { p_shipment_id: id }),
    supabase.from("product_list").select("id, sku, name, effective_duty_pct").eq("status", "active").order("name"),
    supabase.from("supplier_products").select("product_id, last_unit_price").eq("supplier_id", shipment.supplier_id),
  ]);

  const received = shipment.status === "received";
  const cur = shipment.currency;
  const foreignTotal = (lines ?? []).reduce((a, l) => a + l.qty * l.unit_price, 0);
  const billIn = shipment.duty_billed !== null && shipment.import_vat_billed !== null;
  const priceBy = new Map((lastPrices ?? []).map((p) => [p.product_id, p.last_unit_price]));
  const productOptions: ProductOption[] = (products ?? []).map((p) => ({
    id: p.id!, label: `${p.name} · ${p.sku}`, duty: p.effective_duty_pct, lastPrice: priceBy.get(p.id!) ?? null,
  }));
  const costBy = new Map((costing ?? []).map((c) => [c.line_id, c]));
  const canCost = cur === "ZAR" || shipment.rand_paid !== null;

  const sum = (k: "customs_value" | "duty" | "duty_estimate" | "import_vat" | "import_vat_estimate" | "charges" | "landed_total") =>
    (costing ?? []).reduce((a, c) => a + Number(c[k]), 0);
  const variance = (billed: number | null, est: number) =>
    billed !== null && est > 0 && Math.abs(billed - est) > Math.max(50, est * 0.1) ? billed - est : null;
  const dutyGap = shipment.is_import ? variance(shipment.duty_billed, sum("duty_estimate")) : null;
  const vatGap = shipment.is_import ? variance(shipment.import_vat_billed, sum("import_vat_estimate")) : null;

  const missing: string[] = [];
  if (!lines?.length) missing.push("Add at least one item");
  if (cur !== "ZAR" && shipment.rand_paid === null) missing.push("Enter the Rand you paid");
  if (shipment.is_import && !billIn) missing.push("Enter the customs bill when it arrives");
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Johannesburg" });

  return (
    <>
      <PageHeader
        title={shipment.reference}
        intro={`${shipment.supplier?.name ?? ""} · ${shipment.is_import ? `import, invoiced in ${cur}` : "local"}${received ? ` · received ${date(shipment.received_on)}` : ""}`}
      >
        <div className="flex flex-wrap items-center gap-3">
          <ShipmentStatus status={shipment.status} isImport={shipment.is_import} billIn={billIn} />
          <ShipmentActions id={shipment.id} received={received} />
        </div>
      </PageHeader>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="flex min-w-0 flex-col gap-5">
          <Panel title="Items" intro={received ? undefined : `Prices as on the invoice, in ${cur}.`}>
            {lines?.length ? (
              <div className="-mx-5 overflow-x-auto sm:-mx-6">
                <table className="w-full min-w-[620px] text-sm">
                  <thead>
                    <tr className="border-b border-line text-left text-xs font-semibold tracking-wide text-faint uppercase">
                      <th className="px-5 py-2.5 sm:px-6">Product</th>
                      <th className={th}>Qty</th>
                      <th className={th}>Unit price</th>
                      <th className={th}>Line total</th>
                      {shipment.is_import ? <th className={th}>Duty</th> : null}
                      <th className="px-5 py-2.5 sm:px-6"><span className="sr-only">Remove</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {lines.map((l) => (
                      <tr key={l.id} className="border-b border-line last:border-b-0">
                        <td className="px-5 py-2.5 sm:px-6">
                          {l.product ? (
                            <Link href={`/products/${l.product.id}`} className="font-medium text-strong hover:underline">{l.product.name}</Link>
                          ) : null}
                          <div className="font-mono text-xs text-faint">{l.product?.sku}</div>
                        </td>
                        <td className="px-3 py-2.5 text-right">{l.qty}</td>
                        <td className="px-3 py-2.5 text-right">{money(l.unit_price, cur)}</td>
                        <td className="px-3 py-2.5 text-right">{money(l.qty * l.unit_price, cur)}</td>
                        {shipment.is_import ? <td className="px-3 py-2.5 text-right">{pct(l.duty_pct)}</td> : null}
                        <td className="px-5 py-2.5 text-right sm:px-6">{!received ? <RemoveLine id={l.id} /> : null}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-line2 font-semibold text-strong">
                      <td className="px-5 py-2.5 sm:px-6">Invoice total</td>
                      <td className="px-3 py-2.5 text-right">{lines.reduce((a, l) => a + l.qty, 0)}</td>
                      <td />
                      <td className="px-3 py-2.5 text-right">{money(foreignTotal, cur)}</td>
                      {shipment.is_import ? <td /> : null}
                      <td />
                    </tr>
                  </tfoot>
                </table>
              </div>
            ) : (
              <p className="text-sm text-faint">No items yet.</p>
            )}
            {!received ? <AddLineForm shipmentId={shipment.id} currency={cur} products={productOptions} /> : null}
          </Panel>

          {lines?.length ? (
            <Panel
              title={received ? "Landed cost" : "Landed cost preview"}
              intro={
                received
                  ? "What each item cost to get onto your shelf. This is the cost used for stock value and pricing."
                  : !canCost
                    ? "Enter the Rand you paid to see what each item costs."
                    : shipment.is_import && !billIn
                      ? "Estimated from each product's duty rate. It updates when you enter the customs bill."
                      : "Check these before you receive."
              }
            >
              {canCost ? (
                <div className="-mx-5 overflow-x-auto sm:-mx-6">
                  <table className="w-full min-w-[620px] text-sm">
                    <thead>
                      <tr className="border-b border-line text-left text-xs font-semibold tracking-wide text-faint uppercase">
                        <th className="px-5 py-2.5 sm:px-6">Product</th>
                        <th className={th}>Goods (R)</th>
                        {shipment.is_import ? <><th className={th}>Duty</th><th className={th}>Import VAT</th></> : null}
                        {Number(shipment.other_charges) > 0 ? <th className={th}>Fees</th> : null}
                        <th className={th}>Total</th>
                        <th className="px-5 py-2.5 text-right sm:px-6">Per unit</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(lines ?? []).map((l) => {
                        const c = costBy.get(l.id);
                        if (!c) return null;
                        return (
                          <tr key={l.id} className="border-b border-line last:border-b-0">
                            <td className="px-5 py-2.5 sm:px-6">{l.product?.name} <span className="text-faint">× {l.qty}</span></td>
                            <td className="px-3 py-2.5 text-right">{rand(c.customs_value)}</td>
                            {shipment.is_import ? <><td className="px-3 py-2.5 text-right">{rand(c.duty)}</td><td className="px-3 py-2.5 text-right">{rand(c.import_vat)}</td></> : null}
                            {Number(shipment.other_charges) > 0 ? <td className="px-3 py-2.5 text-right">{rand(c.charges)}</td> : null}
                            <td className="px-3 py-2.5 text-right">{rand(c.landed_total)}</td>
                            <td className="px-5 py-2.5 text-right font-semibold text-strong sm:px-6">{rand(c.landed_unit_cost)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="border-t border-line2 font-semibold text-strong">
                        <td className="px-5 py-2.5 sm:px-6">Total</td>
                        <td className="px-3 py-2.5 text-right">{rand(sum("customs_value"))}</td>
                        {shipment.is_import ? <><td className="px-3 py-2.5 text-right">{rand(sum("duty"))}</td><td className="px-3 py-2.5 text-right">{rand(sum("import_vat"))}</td></> : null}
                        {Number(shipment.other_charges) > 0 ? <td className="px-3 py-2.5 text-right">{rand(sum("charges"))}</td> : null}
                        <td className="px-3 py-2.5 text-right">{rand(sum("landed_total"))}</td>
                        <td />
                      </tr>
                    </tfoot>
                  </table>
                </div>
              ) : null}
              {canCost && costing?.[0] && costing[0].fx_rate !== null && cur !== "ZAR" ? (
                <p className="text-xs text-faint">Exchange rate worked out from what you paid: R{Number(costing[0].fx_rate).toFixed(4)} per {cur}.</p>
              ) : null}
              {dutyGap !== null || vatGap !== null ? (
                <p role="status" className="rounded-lg bg-lowb px-3 py-2 text-sm text-warn">
                  The customs bill is {[
                    dutyGap !== null ? `${rand(Math.abs(dutyGap))} ${dutyGap > 0 ? "more" : "less"} duty` : null,
                    vatGap !== null ? `${rand(Math.abs(vatGap))} ${vatGap > 0 ? "more" : "less"} import VAT` : null,
                  ].filter(Boolean).join(" and ")} than expected from the products&apos; duty rates. Check the bill, or the duty % on each item.
                </p>
              ) : null}
            </Panel>
          ) : null}
        </div>

        <div className="flex flex-col gap-5">
          {!received ? <ReceivePanel id={shipment.id} missing={missing} today={today} /> : null}
          <DetailsForm key={shipment.updated_at} shipment={shipment} foreignTotal={foreignTotal} locked={received} />
        </div>
      </div>
    </>
  );
}
