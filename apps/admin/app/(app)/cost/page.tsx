import type { Metadata } from "next";
import { ComingSoon, PageHeader } from "@/components/PageHeader";

export const metadata: Metadata = { title: "Cost & import" };

export default function CostPage() {
  return (
    <>
      <PageHeader title="Cost & import" intro="Supplier price × exchange rate + customs duty + import VAT = landed cost per unit." />
      <ComingSoon
        phase="Arrives in Phase 2"
        items={[
          "Record a shipment with its locked exchange rate",
          "Enter the customs bill once; duty and import VAT are split across items",
          "Landed cost per unit and the updated average cost",
          "A warning when the bill differs from the system's estimate",
        ]}
      />
    </>
  );
}
