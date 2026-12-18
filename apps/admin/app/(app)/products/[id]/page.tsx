import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/PageHeader";
import { Badge, FormMessage, Panel } from "@/components/ui";
import { isUuid } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";
import { loadCategoryChoices } from "../categories";
import { ProductForm } from "../ProductForm";
import { PartnerLinks } from "./PartnerLinks";
import { PhotoManager } from "./PhotoManager";
import { ProductActions } from "./ProductActions";

export const metadata: Metadata = { title: "Product" };

export default async function ProductPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ created?: string }>;
}) {
  const { id } = await params;
  const { created } = await searchParams;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  const [{ data: product }, { data: photos }, { data: links }, { data: partners }, categories] = await Promise.all([
    supabase.from("products").select("*").eq("id", id).maybeSingle(),
    supabase.from("product_images").select("id, storage_path").eq("product_id", id).order("sort_order").order("created_at"),
    supabase.from("supplier_products").select("id, supplier_sku, last_unit_price, currency, preferred, supplier:suppliers(id, name, kind)").eq("product_id", id).order("preferred", { ascending: false }),
    supabase.from("suppliers").select("id, name, currency").eq("active", true).order("name"),
    loadCategoryChoices(supabase),
  ]);
  if (!product) notFound();

  return (
    <>
      <PageHeader title={product.name} intro={`${product.sku}${product.brand ? ` · ${product.brand}` : ""}`}>
        <div className="flex items-center gap-2">
          {product.status === "archived" ? <Badge tone="warn">Archived</Badge> : null}
          <ProductActions id={product.id} name={product.name} status={product.status} />
        </div>
      </PageHeader>
      {created ? <FormMessage saved={`Product added as ${product.sku}. Add photos and stock partners below.`} /> : null}
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_420px]">
        <ProductForm key={product.updated_at} product={product} categories={categories} />
        <div className="flex flex-col gap-5">
          <Panel title="Photos">
            <PhotoManager productId={product.id} photos={photos ?? []} alt={product.name} />
          </Panel>
          <Panel title="Stock partners" intro="Who you buy this from. The preferred partner is used first when you receive stock.">
            <PartnerLinks productId={product.id} links={links ?? []} partners={partners ?? []} />
          </Panel>
        </div>
      </div>
    </>
  );
}
