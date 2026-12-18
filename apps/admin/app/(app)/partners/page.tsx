import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import { Badge, EmptyState, Panel, buttonClass, inputClass } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Stock partners" };

export default async function PartnersPage({ searchParams }: { searchParams: Promise<{ q?: string; show?: string }> }) {
  const { q = "", show = "active" } = await searchParams;
  const supabase = await createClient();
  let query = supabase.from("suppliers").select("id, name, kind, country, currency, contact_name, phone, email, active, supplier_products(count)").order("name");
  if (show !== "all") query = query.eq("active", show !== "archived");
  const term = q.trim().replace(/[%,()]/g, " ");
  if (term) query = query.or(`name.ilike.%${term}%,country.ilike.%${term}%,contact_name.ilike.%${term}%`);
  const { data: partners } = await query;

  return (
    <>
      <PageHeader title="Stock partners" intro="The suppliers you buy from. Import partners carry their currency, so shipments can be converted to Rand.">
        <Link href="/partners/new" className={buttonClass.primary}>+ Add stock partner</Link>
      </PageHeader>
      <form className="flex flex-wrap gap-2" role="search">
        <input name="q" defaultValue={q} placeholder="Search name, country or contact" aria-label="Search stock partners" className={inputClass + " max-w-sm"} />
        <select name="show" defaultValue={show} aria-label="Show" className={inputClass + " w-auto"}>
          <option value="active">Active</option>
          <option value="archived">Archived</option>
          <option value="all">All</option>
        </select>
        <button className={buttonClass.secondary}>Filter</button>
      </form>
      <Panel>
        {partners && partners.length ? (
          <div className="-mx-5 overflow-x-auto sm:-mx-6">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs font-semibold tracking-wide text-faint uppercase">
                  <th className="px-5 py-2.5 sm:px-6">Partner</th>
                  <th className="px-3 py-2.5">Type</th>
                  <th className="px-3 py-2.5">Currency</th>
                  <th className="px-3 py-2.5">Contact</th>
                  <th className="px-5 py-2.5 text-right sm:px-6">Products</th>
                </tr>
              </thead>
              <tbody>
                {partners.map((p) => (
                  <tr key={p.id} className="border-b border-line last:border-b-0 hover:bg-hover">
                    <td className="px-5 py-3 sm:px-6">
                      <Link href={`/partners/${p.id}`} className="font-semibold text-strong hover:underline">{p.name}</Link>
                      <div className="text-xs text-faint">{p.country}{!p.active ? " · archived" : ""}</div>
                    </td>
                    <td className="px-3 py-3">{p.kind === "import" ? <Badge tone="import">Import</Badge> : <Badge>Local</Badge>}</td>
                    <td className="px-3 py-3 font-mono text-xs">{p.currency}</td>
                    <td className="px-3 py-3 text-muted">{[p.contact_name, p.phone ?? p.email].filter(Boolean).join(" · ") || "—"}</td>
                    <td className="px-5 py-3 text-right sm:px-6">{p.supplier_products?.[0]?.count ?? 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : q || show !== "active" ? (
          <p className="text-sm text-faint">No stock partners match.</p>
        ) : (
          <EmptyState title="No stock partners yet" href="/partners/new" cta="Add your first stock partner">
            Add the suppliers you buy from. You can link them to products afterwards.
          </EmptyState>
        )}
      </Panel>
    </>
  );
}
