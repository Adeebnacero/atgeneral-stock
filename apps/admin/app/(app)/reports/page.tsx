import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import { PeriodPicker } from "@/components/PeriodPicker";
import { Panel, buttonClass, pct } from "@/components/ui";
import { date, rand } from "@/lib/money";
import { periodQuery, resolvePeriod } from "@/lib/periods";
import { type Cell, type Kind, SALES_GROUPS, STOCK_GROUPS, VIEWS, loadReport, parseView } from "@/lib/reports";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Reports" };

function show(v: Cell, kind: Kind): string {
  if (v === null || v === undefined || v === "") return "—";
  switch (kind) {
    case "money": return rand(v);
    case "int": return Number(v).toLocaleString("en-ZA");
    case "pct": return pct(Number(v));
    case "date": return date(String(v));
    default: return String(v);
  }
}

export default async function ReportsPage({ searchParams }: {
  searchParams: Promise<{ view?: string; group?: string; period?: string; from?: string; to?: string }>;
}) {
  const sp = await searchParams;
  const view = parseView(sp.view);
  const period = resolvePeriod(sp);
  const supabase = await createClient();
  const report = await loadReport(supabase, view, period, sp.group);
  const groups = view === "sales" ? SALES_GROUPS : view === "stock" ? STOCK_GROUPS : null;
  const href = (v: string, g?: string) => `/reports?${periodQuery(period, { view: v, group: g })}`;
  const csv = `/reports/export?${periodQuery(period, { view, group: report.group })}`;
  const right = (k: Kind) => k === "money" || k === "int" || k === "pct";

  return (
    <>
      <PageHeader title="Reports" intro="Look back at sales, stock and money owed. Download any report as a spreadsheet.">
        <a href={csv} className={buttonClass.secondary} download>Download CSV</a>
      </PageHeader>

      <nav aria-label="Reports" className="flex flex-wrap gap-2">
        {Object.entries(VIEWS).map(([k, label]) => (
          <Link key={k} href={href(k)} aria-current={view === k ? "page" : undefined}
            className={"min-h-11 content-center rounded-lg px-4 text-sm font-semibold " + (view === k ? "bg-accs text-acct" : "text-muted hover:bg-hover hover:text-strong")}>
            {label}
          </Link>
        ))}
      </nav>

      <div className="flex flex-wrap items-center justify-between gap-3">
        {report.usesPeriod ? <PeriodPicker path="/reports" period={period} keep={{ view, group: report.group }} /> : <span />}
        {groups ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-faint">Group by</span>
            <div className="flex flex-wrap gap-1 rounded-lg bg-panel2 p-1">
              {Object.entries(groups).map(([k, label]) => (
                <Link key={k} href={href(view, k)} aria-current={report.group === k ? "page" : undefined}
                  className={"inline-flex min-h-9 items-center rounded-md px-3 text-sm font-medium " + (report.group === k ? "bg-accs text-acct" : "text-muted hover:bg-hover hover:text-strong")}>
                  {label}
                </Link>
              ))}
            </div>
          </div>
        ) : null}
      </div>

      {report.summary ? (
        <div className="grid gap-4 sm:grid-cols-3 xl:grid-cols-5">
          {report.summary.map((s) => (
            <section key={s.label} className="flex flex-col gap-1 rounded-xl border border-line bg-panel p-4">
              <p className="text-xs font-semibold tracking-wide text-faint uppercase">{s.label}</p>
              <p className="font-display text-2xl font-bold text-strong">{show(s.value, s.kind)}</p>
            </section>
          ))}
        </div>
      ) : null}

      <Panel title={report.title} intro={[report.usesPeriod ? period.label : null, report.note].filter(Boolean).join(" · ")}>
        {report.error ? <p className="text-sm text-neg">The report couldn&apos;t load. {report.error}</p> : report.rows.length ? (
          <div className="-mx-5 overflow-x-auto sm:-mx-6">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs font-semibold tracking-wide text-faint uppercase">
                  {report.columns.map((c, i) => (
                    <th key={c.key} className={(i === 0 ? "px-5 sm:px-6 " : i === report.columns.length - 1 ? "px-5 sm:px-6 " : "px-3 ") + "py-2.5 " + (right(c.kind) ? "text-right" : "")}>{c.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {report.rows.map((r, ri) => (
                  <tr key={ri} className="border-b border-line last:border-b-0 hover:bg-hover">
                    {report.columns.map((c, i) => {
                      const v = r.cells[c.key] ?? null;
                      const text = show(v, c.kind);
                      const neg = (c.kind === "money" || c.kind === "int") && typeof v === "number" && v < 0;
                      return (
                        <td key={c.key} className={(i === 0 ? "px-5 sm:px-6 " : i === report.columns.length - 1 ? "px-5 sm:px-6 " : "px-3 ") + "py-2.5 " + (right(c.kind) ? "text-right " : "") + (neg ? "text-neg" : i === 0 ? "font-medium text-strong" : "text-fg2")}>
                          {i === 0 && r.href ? <Link href={r.href} className="hover:underline">{text}</Link>
                            : c.key === "product" && r.href ? <Link href={r.href} className="hover:underline">{text}</Link> : text}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
              {report.totals ? (
                <tfoot>
                  <tr className="border-t border-line2 font-semibold text-strong">
                    {report.columns.map((c, i) => (
                      <td key={c.key} className={(i === 0 ? "px-5 sm:px-6 " : i === report.columns.length - 1 ? "px-5 sm:px-6 " : "px-3 ") + "py-2.5 " + (right(c.kind) ? "text-right" : "")}>
                        {report.totals![c.key] === undefined ? "" : show(report.totals![c.key] ?? null, c.kind)}
                      </td>
                    ))}
                  </tr>
                </tfoot>
              ) : null}
            </table>
          </div>
        ) : (
          <p className="text-sm text-faint">
            {view === "unpaid" ? "Nothing owed. Every issued invoice has been paid."
              : view === "stock" ? "No stock on hand yet."
              : "Nothing in this period."}
          </p>
        )}
      </Panel>
    </>
  );
}
