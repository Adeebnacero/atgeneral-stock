import type { Metadata } from "next";
import Link from "next/link";
import { BarChart } from "@/components/BarChart";
import { PageHeader } from "@/components/PageHeader";
import { PeriodPicker } from "@/components/PeriodPicker";
import { Badge, EmptyState, Panel, Stat, buttonClass } from "@/components/ui";
import { date, rand } from "@/lib/money";
import { buckets, periodQuery, resolvePeriod } from "@/lib/periods";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Dashboard" };

type Summary = {
  can_see_cost: boolean; sales: number; items: number; revenue: number; cost: number | null; profit: number | null;
  margin_pct: number | null; stock_units: number; stock_products: number; stock_value_cost: number | null;
  stock_value_sell: number; stock_unpriced_units: number; unpaid_count: number; unpaid_total: number;
  overdue_count: number; overdue_total: number; prices_to_review: number; low_stock: number; out_of_stock: number;
};

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ period?: string; from?: string; to?: string }> }) {
  const period = resolvePeriod(await searchParams);
  const chart = buckets(period.from, period.to);
  const supabase = await createClient();
  const [summaryRes, chartRes, topRes, lowRes, unpaidRes] = await Promise.all([
    supabase.rpc("dashboard_summary", { p_from: period.from, p_to: period.to }),
    supabase.rpc("report_sales", { p_from: period.from, p_to: period.to, p_group: chart.group }),
    supabase.rpc("report_sales", { p_from: period.from, p_to: period.to, p_group: "product" }),
    supabase.from("low_stock").select("product_id, name, sku, on_hand, reorder_level").order("on_hand").order("name").limit(8),
    supabase.from("document_list").select("id, number, bill_to_name, total, due_date, overdue")
      .eq("kind", "invoice").eq("status", "issued").order("due_date", { ascending: true, nullsFirst: false }).limit(5),
  ]);
  const s = summaryRes.data as Summary | null;
  if (!s) {
    return (
      <>
        <PageHeader title="Dashboard" />
        <Panel><p className="text-sm text-neg">The figures couldn&apos;t load. {summaryRes.error?.message}</p></Panel>
      </>
    );
  }
  const showCost = s.can_see_cost;
  const byKey = new Map((chartRes.data ?? []).map((r) => [r.key, r]));
  const points = chart.keys.map((k) => {
    const r = byKey.get(k.key);
    return { key: k.key, label: k.label, values: showCost ? [r?.revenue ?? 0, r?.profit ?? 0] : [r?.revenue ?? 0] };
  });
  const series = showCost
    ? [{ name: "Sales", color: "var(--atg-s1)" }, { name: "Profit", color: "var(--atg-s2)" }]
    : [{ name: "Sales", color: "var(--atg-s1)" }];
  const top = (topRes.data ?? []).slice(0, 5);
  const low = lowRes.data ?? [];
  const unpaid = unpaidRes.data ?? [];
  const history = showCost
    ? (await supabase.from("stock_value_history").select("*").order("taken_on", { ascending: false }).limit(60)).data ?? []
    : [];
  const reportLink = (view: string) => `/reports?${periodQuery(period, { view })}`;

  return (
    <>
      <PageHeader title="Dashboard" intro="Sales, stock and money owed at a glance. Prices in Rand.">
        <Link href={reportLink("sales")} className={buttonClass.secondary}>Reports</Link>
      </PageHeader>

      <PeriodPicker path="/" period={period} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label={`Sales · ${period.label}`} value={rand(s.revenue)}
          note={`${s.items} item${s.items === 1 ? "" : "s"} in ${s.sales} sale${s.sales === 1 ? "" : "s"}`} />
        {showCost ? (
          <>
            <Stat label="Profit" value={rand(s.profit)} tone={(s.profit ?? 0) < 0 ? "neg" : "strong"} note="Sales less the cost of the stock sold" />
            <Stat label="Margin" value={s.margin_pct === null ? "—" : `${s.margin_pct}%`} note="Profit as a share of sales" />
          </>
        ) : null}
        <Stat label="Unpaid invoices" value={rand(s.unpaid_total)} tone={s.overdue_count ? "warn" : "strong"}
          note={s.unpaid_count ? `${s.unpaid_count} unpaid${s.overdue_count ? `, ${s.overdue_count} overdue (${rand(s.overdue_total)})` : ""}` : "Nothing owed"}
          href={reportLink("unpaid")} cta="See who owes" />
      </div>

      <Panel title="Sales over time" intro={showCost ? "Sales and profit per " + chart.group + "." : "Sales per " + chart.group + "."}>
        {s.sales ? <BarChart points={points} series={series} title={`Sales${showCost ? " and profit" : ""} per ${chart.group}, ${period.label}`} />
          : <p className="text-sm text-faint">No sales in this period yet.</p>}
      </Panel>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {showCost ? <Stat label="Stock value at cost" value={rand(s.stock_value_cost, 0)} note={`${s.stock_units} units across ${s.stock_products} products`} /> : null}
        <Stat label="Stock value at selling price" value={rand(s.stock_value_sell, 0)}
          note={s.stock_unpriced_units ? `${s.stock_unpriced_units} unit${s.stock_unpriced_units === 1 ? "" : "s"} have no price yet` : `${s.stock_units} units in stock`}
          href={reportLink("stock")} cta="Stock value report" />
        <Stat label="Low or out of stock" value={s.low_stock + s.out_of_stock} tone={s.low_stock + s.out_of_stock ? "warn" : "strong"}
          note={`${s.out_of_stock} out of stock, ${s.low_stock} low`} href="/stock?show=low" cta="Show the list" />
        <Stat label="Prices to review" value={s.prices_to_review} tone={s.prices_to_review ? "warn" : "strong"}
          note="Cost or markup changed, or no price yet" href="/pricing?show=review" cta="Review prices" />
      </div>

      {showCost && history.length > 1 ? (
        <Panel title="Stock value over time" intro="Saved every night at closing time.">
          <BarChart
            title="Stock value at cost and at selling price, per day"
            series={[{ name: "At cost", color: "var(--atg-s1)" }, { name: "At selling price", color: "var(--atg-s2)" }]}
            points={[...history].reverse().map((h) => ({
              key: h.taken_on ?? "", label: date(h.taken_on).replace(/ \d{4}$/, ""), values: [h.value_cost, h.value_sell],
            }))}
          />
        </Panel>
      ) : showCost ? (
        <p className="text-xs text-faint">Stock value is saved every night from now on, so a trend shows here after a couple of days.</p>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel title="Top sellers" intro={period.label} actions={<Link href={reportLink("sales") + "&group=product"} className={buttonClass.link}>All products</Link>}>
          {top.length ? (
            <ol className="flex flex-col gap-2.5 text-sm">
              {top.map((t, i) => (
                <li key={t.key} className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 truncate text-fg2"><span className="mr-2 text-faint">{i + 1}.</span>{t.label}</span>
                  <span className="shrink-0 text-right">
                    <span className="font-semibold text-strong">{rand(t.revenue)}</span>
                    <span className="block text-xs text-faint">{t.qty} sold{showCost && t.profit !== null ? ` · ${rand(t.profit)} profit` : ""}</span>
                  </span>
                </li>
              ))}
            </ol>
          ) : <p className="text-sm text-faint">Nothing sold in this period.</p>}
        </Panel>

        <Panel title="Low stock" actions={<Link href="/stock?show=low" className={buttonClass.link}>All</Link>}>
          {low.length ? (
            <ul className="flex flex-col gap-2.5 text-sm">
              {low.map((l) => (
                <li key={l.product_id} className="flex items-center justify-between gap-3">
                  <Link href={`/products/${l.product_id}`} className="min-w-0 truncate text-fg2 hover:underline">{l.name}</Link>
                  {(l.on_hand ?? 0) <= 0 ? <Badge tone="warn">Out</Badge>
                    : <span className="shrink-0 text-xs text-warn">{l.on_hand} left · reorder at {l.reorder_level}</span>}
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-faint">Nothing is low. Everything is above its reorder level.</p>}
        </Panel>

        <Panel title="Unpaid invoices" actions={<Link href={reportLink("unpaid")} className={buttonClass.link}>All</Link>}>
          {unpaid.length ? (
            <ul className="flex flex-col gap-2.5 text-sm">
              {unpaid.map((d) => (
                <li key={d.id} className="flex items-baseline justify-between gap-3">
                  <Link href={`/invoices/${d.id}`} className="min-w-0 truncate text-fg2 hover:underline">
                    {d.number} · {d.bill_to_name ?? "No customer"}
                  </Link>
                  <span className="shrink-0 text-right">
                    <span className="font-semibold text-strong">{rand(d.total)}</span>
                    <span className={"block text-xs " + (d.overdue ? "text-warn" : "text-faint")}>{d.due_date ? `${d.overdue ? "Was due" : "Due"} ${date(d.due_date)}` : "No due date"}</span>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="Nothing owed">Every issued invoice has been paid.</EmptyState>
          )}
        </Panel>
      </div>
    </>
  );
}
