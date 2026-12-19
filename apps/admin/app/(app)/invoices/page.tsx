import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import { EmptyState, Panel, inputClass, buttonClass } from "@/components/ui";
import { date, rand } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";
import { DocStatus } from "./DocStatus";
import { NewDocButton } from "./NewDocButton";

export const metadata: Metadata = { title: "Invoices" };

export default async function InvoicesPage({ searchParams }: { searchParams: Promise<{ kind?: string; show?: string; q?: string }> }) {
  const sp = await searchParams;
  const kind = sp.kind === "quote" ? "quote" : "invoice";
  const show = sp.show ?? "all";
  const q = sp.q ?? "";
  const supabase = await createClient();
  let query = supabase.from("document_list").select("*").eq("kind", kind).order("created_at", { ascending: false }).limit(300);
  if (show !== "all") query = query.eq("status", show as "draft");
  const term = q.trim().replace(/[%,()]/g, " ");
  if (term) query = query.or(`number.ilike.%${term}%,bill_to_name.ilike.%${term}%,reference.ilike.%${term}%`);
  const [{ data: docs }, { data: open }] = await Promise.all([
    query,
    supabase.from("document_list").select("total, overdue").eq("kind", "invoice").eq("status", "issued"),
  ]);
  const owing = (open ?? []).reduce((a, d) => a + Number(d.total), 0);
  const overdue = (open ?? []).filter((d) => d.overdue).reduce((a, d) => a + Number(d.total), 0);
  const tab = (k: string, label: string) => (
    <Link href={`/invoices?kind=${k}`} aria-current={kind === k ? "page" : undefined}
      className={"min-h-11 content-center rounded-lg px-4 text-sm font-semibold " + (kind === k ? "bg-accs text-acct" : "text-muted hover:bg-hover hover:text-strong")}>
      {label}
    </Link>
  );

  return (
    <>
      <PageHeader title="Invoices & quotes" intro="Quote, invoice and get paid. Download a PDF or email it straight to the customer.">
        <div className="flex flex-wrap gap-2">
          <NewDocButton kind="quote" primary={kind === "quote"} />
          <NewDocButton kind="invoice" primary={kind === "invoice"} />
        </div>
      </PageHeader>

      <div className="grid gap-4 sm:grid-cols-2">
        <Panel><p className="text-xs font-semibold tracking-wide text-faint uppercase">Owed to you</p><p className="font-display text-3xl font-bold text-strong">{rand(owing)}</p><p className="text-xs text-faint">{open?.length ?? 0} unpaid invoice{open?.length === 1 ? "" : "s"}</p></Panel>
        <Panel><p className="text-xs font-semibold tracking-wide text-faint uppercase">Overdue</p><p className={"font-display text-3xl font-bold " + (overdue ? "text-warn" : "text-strong")}>{rand(overdue)}</p><p className="text-xs text-faint">Past the due date</p></Panel>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav className="flex gap-1" aria-label="Document type">{tab("invoice", "Invoices")}{tab("quote", "Quotes")}</nav>
        <form className="flex flex-wrap gap-2" role="search">
          <input type="hidden" name="kind" value={kind} />
          <input name="q" defaultValue={q} placeholder="Number, customer or reference" aria-label="Search" className={inputClass + " w-64"} />
          <select name="show" defaultValue={show} aria-label="Status" className={inputClass + " w-auto"}>
            <option value="all">All</option>
            <option value="draft">Drafts</option>
            <option value="issued">{kind === "invoice" ? "Unpaid" : "Sent"}</option>
            {kind === "invoice" ? <option value="paid">Paid</option> : <><option value="accepted">Accepted</option><option value="declined">Declined</option></>}
            <option value="cancelled">Cancelled</option>
          </select>
          <button className={buttonClass.secondary}>Filter</button>
        </form>
      </div>

      <Panel>
        {docs?.length ? (
          <div className="-mx-5 overflow-x-auto sm:-mx-6">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs font-semibold tracking-wide text-faint uppercase">
                  <th className="px-5 py-2.5 sm:px-6">Number</th>
                  <th className="px-3 py-2.5">Customer</th>
                  <th className="px-3 py-2.5">{kind === "invoice" ? "Due" : "Valid until"}</th>
                  <th className="px-3 py-2.5 text-right">Total</th>
                  <th className="px-5 py-2.5 sm:px-6">Status</th>
                </tr>
              </thead>
              <tbody>
                {docs.map((d) => (
                  <tr key={d.id} className="border-b border-line last:border-b-0 hover:bg-hover">
                    <td className="px-5 py-3 sm:px-6">
                      <Link href={`/invoices/${d.id}`} className="font-semibold text-strong hover:underline">{d.number ?? "Draft"}</Link>
                      <div className="text-xs text-faint">{date(d.issue_date)}{d.sent_at ? " · emailed" : ""}</div>
                    </td>
                    <td className="px-3 py-3">{d.bill_to_name ?? <span className="text-faint">No customer yet</span>}</td>
                    <td className="px-3 py-3 text-muted">{date(d.due_date)}</td>
                    <td className="px-3 py-3 text-right font-semibold text-strong">{rand(d.total)}</td>
                    <td className="px-5 py-3 sm:px-6"><DocStatus status={d.status} kind={d.kind} overdue={d.overdue} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : term || show !== "all" ? <p className="text-sm text-faint">Nothing matches.</p> : (
          <EmptyState title={kind === "quote" ? "No quotes yet" : "No invoices yet"}>
            Start one with the button above. Add products from your stock list or type in a service.
          </EmptyState>
        )}
      </Panel>
    </>
  );
}
