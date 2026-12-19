import type { Metadata } from "next";
import { PageHeader } from "@/components/PageHeader";
import { CustomerForm } from "../CustomerForm";

export const metadata: Metadata = { title: "New customer" };

export default function NewCustomerPage() {
  return (
    <>
      <PageHeader title="New customer" />
      <CustomerForm />
    </>
  );
}
