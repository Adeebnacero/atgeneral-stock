import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/PageHeader";
import { Panel } from "@/components/ui";
import { isUuid } from "@/lib/forms";
import { date, rand } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";
import { DocStatus } from "../../invoices/DocStatus";
import { NewDocButton } from "../../invoices/NewDocButton";
import { CustomerForm } from "../CustomerForm";
import { DeleteCustomer } from "./DeleteCustomer";

export const metadata: Metadata = { title: "Customer" };

export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  const [{ data: customer }, { data: docs }] = await Promise.all([
    supabase.from("customers").select("*").eq("id", id).maybeSingle(),
    supabase.from("document_list").select("*").eq("customer_id", id).order("created_at", { ascending: false }),
  ]);
  if (!customer) notFound();
  return (
    <>
      <PageHeader title={customer.name}>
        <div className="flex flex-wrap items-center gap-2">
          <NewDocButton kind="quote" customerId={id} primary={false} />
          <NewDocButton kind="invoice" customerId={id} />
          <DeleteCustomer id={id} name={customer.name} />
        </div>
      </PageHeader>
      <CustomerForm key={customer.updated_at} customer={customer} />
      <div className="max-w-[760px]">
        <Panel title="Quotes and invoices">
          {docs?.length ? (
            <ul className="flex flex-col divide-y divide-line text-sm">
              {docs.map((d) => (
                <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <Link href={`/invoices/${d.id}`} className="font-medium text-strong hover:underline">
                    {d.number ?? `Draft ${d.kind}`} <span className="font-normal text-faint">· {date(d.issue_date)}</span>
                  </Link>
                  <span className="flex items-center gap-3"><span>{rand(d.total)}</span><DocStatus status={d.status} kind={d.kind} overdue={d.overdue} /></span>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-faint">None yet.</p>}
        </Panel>
      </div>
    </>
  );
}
