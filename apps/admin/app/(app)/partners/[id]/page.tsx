import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/PageHeader";
import { Badge, FormMessage, Panel } from "@/components/ui";
import { isUuid } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";
import { PartnerActions } from "../PartnerActions";
import { PartnerForm } from "../PartnerForm";

export const metadata: Metadata = { title: "Stock partner" };

export default async function PartnerPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ created?: string }>;
}) {
  const { id } = await params;
  const { created } = await searchParams;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  const [{ data: partner }, { data: links }] = await Promise.all([
    supabase.from("suppliers").select("*").eq("id", id).maybeSingle(),
    supabase.from("supplier_products").select("id, supplier_sku, last_unit_price, currency, preferred, products(id, sku, name, status)").eq("supplier_id", id),
  ]);
  if (!partner) notFound();

  return (
    <>
      <PageHeader title={partner.name} intro={`${partner.kind === "import" ? "Import" : "Local"} · ${partner.country} · ${partner.currency}`}>
        <div className="flex items-center gap-2">
          {!partner.active ? <Badge tone="warn">Archived</Badge> : null}
          <PartnerActions id={partner.id} name={partner.name} active={partner.active} />
        </div>
      </PageHeader>
      {created ? <FormMessage saved="Stock partner added. Link products to them from each product's page." /> : null}
      <PartnerForm key={partner.updated_at} partner={partner} />
      <div className="max-w-[900px]">
        <Panel title="Products from this partner" intro="Link products from each product's page.">
          {links && links.length ? (
            <ul className="flex flex-col divide-y divide-line text-sm">
              {links.map((l) => l.products ? (
                <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <Link href={`/products/${l.products.id}`} className="font-medium text-strong hover:underline">
                    <span className="mr-2 font-mono text-xs text-faint">{l.products.sku}</span>{l.products.name}
                  </Link>
                  <span className="flex items-center gap-2 text-muted">
                    {l.supplier_sku ? <span className="font-mono text-xs">{l.supplier_sku}</span> : null}
                    {l.last_unit_price !== null ? <span>{l.currency} {Number(l.last_unit_price).toFixed(2)}</span> : null}
                    {l.preferred ? <Badge tone="accent">Preferred</Badge> : null}
                  </span>
                </li>
              ) : null)}
            </ul>
          ) : (
            <p className="text-sm text-faint">No products linked yet.</p>
          )}
        </Panel>
      </div>
    </>
  );
}
