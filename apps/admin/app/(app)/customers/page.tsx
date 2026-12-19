import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import { EmptyState, Panel, buttonClass, inputClass } from "@/components/ui";
import { rand } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Customers" };

export default async function CustomersPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = "" } = await searchParams;
  const supabase = await createClient();
  let query = supabase.from("customers").select("id, name, contact_name, email, phone").order("name");
  const term = q.trim().replace(/[%,()]/g, " ");
  if (term) query = query.or(`name.ilike.%${term}%,email.ilike.%${term}%,phone.ilike.%${term}%,contact_name.ilike.%${term}%`);
  const [{ data: customers }, { data: owed }] = await Promise.all([
    query,
    supabase.from("document_list").select("customer_id, total").eq("kind", "invoice").eq("status", "issued"),
  ]);
  const owedBy = new Map<string, number>();
  for (const d of owed ?? []) if (d.customer_id) owedBy.set(d.customer_id, (owedBy.get(d.customer_id) ?? 0) + Number(d.total));

  return (
    <>
      <PageHeader title="Customers" intro="People and businesses you quote and invoice.">
        <Link href="/customers/new" className={buttonClass.primary}>+ Add customer</Link>
      </PageHeader>
      <form className="flex gap-2" role="search">
        <input name="q" defaultValue={q} placeholder="Search name, email or phone" aria-label="Search customers" className={inputClass + " max-w-sm"} />
        <button className={buttonClass.secondary}>Search</button>
      </form>
      <Panel>
        {customers?.length ? (
          <div className="-mx-5 overflow-x-auto sm:-mx-6">
            <table className="w-full min-w-[560px] text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs font-semibold tracking-wide text-faint uppercase">
                  <th className="px-5 py-2.5 sm:px-6">Customer</th>
                  <th className="px-3 py-2.5">Contact</th>
                  <th className="px-5 py-2.5 text-right sm:px-6">Owing</th>
                </tr>
              </thead>
              <tbody>
                {customers.map((c) => (
                  <tr key={c.id} className="border-b border-line last:border-b-0 hover:bg-hover">
                    <td className="px-5 py-3 sm:px-6"><Link href={`/customers/${c.id}`} className="font-semibold text-strong hover:underline">{c.name}</Link>{c.contact_name ? <div className="text-xs text-faint">{c.contact_name}</div> : null}</td>
                    <td className="px-3 py-3 text-muted">{[c.email, c.phone].filter(Boolean).join(" · ") || "—"}</td>
                    <td className="px-5 py-3 text-right sm:px-6">{owedBy.get(c.id) ? <span className="font-semibold text-warn">{rand(owedBy.get(c.id))}</span> : <span className="text-faint">—</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : term ? <p className="text-sm text-faint">No customers match.</p> : (
          <EmptyState title="No customers yet" href="/customers/new" cta="Add your first customer">
            You can also type a one-off customer straight onto an invoice.
          </EmptyState>
        )}
      </Panel>
    </>
  );
}
