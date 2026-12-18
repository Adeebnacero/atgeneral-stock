import type { Metadata } from "next";
import { PageHeader } from "@/components/PageHeader";
import { PartnerForm } from "../PartnerForm";

export const metadata: Metadata = { title: "New stock partner" };

export default function NewPartnerPage() {
  return (
    <>
      <PageHeader title="New stock partner" intro="A supplier you buy stock from, here or overseas." />
      <PartnerForm />
    </>
  );
}
