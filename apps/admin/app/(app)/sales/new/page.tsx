import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import { todayInSA } from "@/lib/documents";
import { loadStockPicks } from "@/lib/productPicks";
import { createClient } from "@/lib/supabase/server";
import { SaleForm } from "./SaleForm";

export const metadata: Metadata = { title: "Record a sale" };

export default async function NewSalePage() {
  const supabase = await createClient();
  const [products, { data: channels }, { data: customers }] = await Promise.all([
    loadStockPicks(supabase),
    supabase.from("sales_channels").select("id, name").eq("active", true).order("sort_order").order("name"),
    supabase.from("customers").select("id, name").eq("active", true).order("name"),
  ]);
  return (
    <>
      <Link href="/sales" className="text-sm text-muted hover:text-strong">← All sales</Link>
      <PageHeader title="Record a sale" intro="Stock comes off as soon as you record it. You can reverse a sale later if you made a mistake." />
      <SaleForm products={products} channels={channels ?? []} customers={customers ?? []} today={todayInSA()} />
    </>
  );
}
