import type { Metadata } from "next";
import { PageHeader } from "@/components/PageHeader";
import { createClient } from "@/lib/supabase/server";
import { NewShipmentForm } from "./NewShipmentForm";

export const metadata: Metadata = { title: "New shipment" };

export default async function NewShipmentPage() {
  const supabase = await createClient();
  const { data: partners } = await supabase.from("suppliers").select("id, name, kind, currency").eq("active", true).order("name");
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Johannesburg" });
  return (
    <>
      <PageHeader title="New shipment" intro="One supplier invoice. You'll add the items next." />
      <NewShipmentForm partners={partners ?? []} today={today} />
    </>
  );
}
