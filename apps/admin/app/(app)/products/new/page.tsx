import type { Metadata } from "next";
import { PageHeader } from "@/components/PageHeader";
import { createClient } from "@/lib/supabase/server";
import { loadCategoryChoices } from "../categories";
import { ProductForm } from "../ProductForm";

export const metadata: Metadata = { title: "New product" };

export default async function NewProductPage() {
  const supabase = await createClient();
  const categories = await loadCategoryChoices(supabase);
  return (
    <>
      <PageHeader title="New product" intro="Save the details first, then add photos and stock partners." />
      <div className="max-w-[900px]"><ProductForm categories={categories} /></div>
    </>
  );
}
