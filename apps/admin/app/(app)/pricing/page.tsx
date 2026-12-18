import type { Metadata } from "next";
import { ComingSoon, PageHeader } from "@/components/PageHeader";

export const metadata: Metadata = { title: "Pricing" };

export default function PricingPage() {
  return (
    <>
      <PageHeader title="Pricing" intro="Recommended price = landed cost × (1 + category markup), rounded up to the next R x9.99." />
      <ComingSoon
        phase="Arrives in Phase 4"
        items={[
          "Markup per category with a per-product override",
          "Recommended price next to your current price",
          "Approve a price change and keep its history",
          "Flags for prices below your minimum margin",
        ]}
      />
    </>
  );
}
