import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/PageHeader";
import { Badge, FormMessage, Panel } from "@/components/ui";
import { isUuid } from "@/lib/forms";
import { date, rand } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";
import { ReverseSale } from "./ReverseSale";

export const metadata: Metadata = { title: "Sale" };

export default async function SalePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  const { id } = await params;
  const { saved } = await searchParams;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  const [{ data: sale }, { data: lines }, { data: canSeeCost }] = await Promise.all([
    supabase.from("sale_list").select("*").eq("id", id).maybeSingle(),
    supabase.from("sale_lines").select("*, products(name, sku)").eq("sale_id", id).order("sort_order"),
    supabase.rpc("can_see_cost"),
  ]);
  if (!sale) notFound();
  const reversed = sale.status === "reversed";

  return (
    <>
      <Link href="/sales" className="text-sm text-muted hover:text-strong">← All sales</Link>
      <PageHeader title={`Sale ${sale.reference}`} intro={[date(sale.sold_on), sale.channel_name, sale.customer_name].filter(Boolean).join(" · ")}>
        {reversed ? <Badge>Reversed</Badge> : <Badge tone="accent">Recorded</Badge>}
      </PageHeader>
      {saved && !reversed ? <FormMessage saved="Sale recorded. Stock has been taken off." /> : null}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Panel title="Items">
          <div className="-mx-5 overflow-x-auto sm:-mx-6">
            <table className="w-full min-w-[560px] text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs font-semibold tracking-wide text-faint uppercase">
                  <th className="px-5 py-2.5 sm:px-6">Product</th>
                  <th className="px-3 py-2.5 text-right">Qty</th>
                  <th className="px-3 py-2.5 text-right">Price each</th>
                  {canSeeCost ? <th className="px-3 py-2.5 text-right">Cost each</th> : null}
                  <th className="px-5 py-2.5 text-right sm:px-6">Total</th>
                </tr>
              </thead>
              <tbody>
                {(lines ?? []).map((l) => (
                  <tr key={l.id} className="border-b border-line last:border-b-0">
                    <td className="px-5 py-3 sm:px-6">
                      <Link href={`/products/${l.product_id}`} className="font-semibold text-strong hover:underline">{l.products?.name}</Link>
                      <div className="text-xs text-faint">{l.products?.sku}</div>
                    </td>
                    <td className="px-3 py-3 text-right">{l.qty}</td>
                    <td className="px-3 py-3 text-right">{rand(l.unit_price)}</td>
                    {canSeeCost ? <td className="px-3 py-3 text-right text-muted">{rand(l.unit_cost)}</td> : null}
                    <td className="px-5 py-3 text-right font-semibold text-strong sm:px-6">{rand(l.line_total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>

        <div className="flex flex-col gap-5">
          <Panel title="Summary">
            <dl className="flex flex-col gap-2 text-sm">
              <div className="flex justify-between"><dt className="text-muted">Total</dt><dd className="font-semibold text-strong">{rand(sale.total)}</dd></div>
              {canSeeCost ? (
                <>
                  <div className="flex justify-between"><dt className="text-muted">Cost of stock</dt><dd>{rand(sale.cost)}</dd></div>
                  <div className="flex justify-between border-t border-line pt-2"><dt className="text-muted">Profit</dt><dd className="font-semibold text-strong">{rand(sale.profit)}</dd></div>
                </>
              ) : null}
            </dl>
            {sale.document_id ? <Link href={`/invoices/${sale.document_id}`} className="text-sm font-medium text-acct hover:underline">From invoice {sale.document_number}</Link> : null}
            {sale.note ? <p className="text-sm text-muted">{sale.note}</p> : null}
          </Panel>
          {reversed ? (
            <Panel><p className="text-sm text-muted">This sale was reversed and its stock put back. It no longer counts towards sales or profit.</p></Panel>
          ) : (
            <Panel title="Made a mistake?" intro="Reversing puts the stock back at the same cost and keeps a record. Then record the sale again correctly.">
              <ReverseSale id={sale.id!} reference={sale.reference!} />
            </Panel>
          )}
        </div>
      </div>
    </>
  );
}
