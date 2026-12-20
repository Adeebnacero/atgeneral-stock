import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import { Badge, EmptyState, Panel, buttonClass, inputClass } from "@/components/ui";
import { todayInSA } from "@/lib/documents";
import { date, rand } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Sales" };

export default async function SalesPage({ searchParams }: { searchParams: Promise<{ channel?: string; month?: string }> }) {
  const sp = await searchParams;
  const today = todayInSA();
  const month = /^\d{4}-\d{2}$/.test(sp.month ?? "") ? sp.month! : today.slice(0, 7);
  const y = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7));
  const from = `${month}-01`;
  const to = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
  const supabase = await createClient();
  let query = supabase.from("sale_list").select("*").gte("sold_on", from).lt("sold_on", to)
    .order("sold_on", { ascending: false }).order("created_at", { ascending: false });
  if (sp.channel) query = query.eq("channel_id", sp.channel);
  const [{ data: sales }, { data: channels }, { data: canSeeCost }] = await Promise.all([
    query,
    supabase.from("sales_channels").select("id, name").order("sort_order").order("name"),
    supabase.rpc("can_see_cost"),
  ]);
  const live = (sales ?? []).filter((s) => s.status === "recorded");
  const total = live.reduce((a, s) => a + Number(s.total), 0);
  const profit = live.reduce((a, s) => a + Number(s.profit), 0);
  const items = live.reduce((a, s) => a + Number(s.item_count), 0);
  const margin = total > 0 ? (profit / total) * 100 : null;
  const monthLabel = new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-ZA", { month: "long", year: "numeric", timeZone: "UTC" });
  const shift = (d: number) => new Date(Date.UTC(y, m - 1 + d, 1)).toISOString().slice(0, 7);
  const qs = (mo: string) => `/sales?month=${mo}${sp.channel ? `&channel=${sp.channel}` : ""}`;

  return (
    <>
      <PageHeader title="Sales" intro="Every sale takes stock off at its average cost, so profit is worked out for you.">
        <Link href="/sales/new" className={buttonClass.primary}>Record a sale</Link>
      </PageHeader>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Link href={qs(shift(-1))} className={buttonClass.secondary} aria-label="Previous month">←</Link>
          <span className="min-w-36 text-center font-display text-lg font-semibold text-strong">{monthLabel}</span>
          {month < today.slice(0, 7) ? <Link href={qs(shift(1))} className={buttonClass.secondary} aria-label="Next month">→</Link> : <span className="w-11" />}
        </div>
        <form className="flex gap-2">
          <input type="hidden" name="month" value={month} />
          <select name="channel" defaultValue={sp.channel ?? ""} aria-label="Where" className={inputClass + " w-auto"}>
            <option value="">Everywhere</option>
            {(channels ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <button className={buttonClass.secondary}>Filter</button>
        </form>
      </div>

      <div className={"grid gap-4 " + (canSeeCost ? "sm:grid-cols-3" : "sm:grid-cols-1")}>
        <Panel><p className="text-xs font-semibold tracking-wide text-faint uppercase">Sales</p><p className="font-display text-3xl font-bold text-strong">{rand(total)}</p><p className="text-xs text-faint">{items} item{items === 1 ? "" : "s"} in {live.length} sale{live.length === 1 ? "" : "s"}</p></Panel>
        {canSeeCost ? <>
        <Panel><p className="text-xs font-semibold tracking-wide text-faint uppercase">Profit</p><p className="font-display text-3xl font-bold text-strong">{rand(profit)}</p><p className="text-xs text-faint">Sales less the cost of the stock sold</p></Panel>
        <Panel><p className="text-xs font-semibold tracking-wide text-faint uppercase">Margin</p><p className="font-display text-3xl font-bold text-strong">{margin === null ? "—" : `${margin.toFixed(1)}%`}</p><p className="text-xs text-faint">Profit as a share of sales</p></Panel>
        </> : null}
      </div>

      <Panel>
        {sales?.length ? (
          <div className="-mx-5 overflow-x-auto sm:-mx-6">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs font-semibold tracking-wide text-faint uppercase">
                  <th className="px-5 py-2.5 sm:px-6">Sale</th>
                  <th className="px-3 py-2.5">Where</th>
                  <th className="px-3 py-2.5">Customer</th>
                  <th className="px-3 py-2.5 text-right">Items</th>
                  <th className="px-3 py-2.5 text-right">Total</th>
                  <th className="px-5 py-2.5 text-right sm:px-6">{canSeeCost ? "Profit" : ""}</th>
                </tr>
              </thead>
              <tbody>
                {sales.map((s) => (
                  <tr key={s.id} className={"border-b border-line last:border-b-0 hover:bg-hover " + (s.status === "reversed" ? "opacity-60" : "")}>
                    <td className="px-5 py-3 sm:px-6">
                      <Link href={`/sales/${s.id}`} className="font-semibold text-strong hover:underline">{s.reference}</Link>
                      <div className="text-xs text-faint">{date(s.sold_on)}{s.document_number ? ` · ${s.document_number}` : ""}</div>
                    </td>
                    <td className="px-3 py-3 text-muted">{s.channel_name ?? "—"}</td>
                    <td className="px-3 py-3 text-muted">{s.customer_name ?? "—"}</td>
                    <td className="px-3 py-3 text-right">{s.item_count}</td>
                    <td className="px-3 py-3 text-right font-semibold text-strong">{rand(s.total)}</td>
                    <td className="px-5 py-3 text-right sm:px-6">{s.status === "reversed" ? <Badge>Reversed</Badge> : canSeeCost ? rand(s.profit) : null}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : sp.channel ? <p className="text-sm text-faint">No sales here this month.</p> : (
          <EmptyState title={`No sales in ${monthLabel}`} href="/sales/new" cta="Record a sale">
            Record what you sold and stock comes off straight away. You can also record a paid invoice as a sale from the invoice page.
          </EmptyState>
        )}
      </Panel>
    </>
  );
}
