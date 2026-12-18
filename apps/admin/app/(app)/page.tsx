import { ComingSoon, PageHeader } from "@/components/PageHeader";

export default function DashboardPage() {
  return (
    <>
      <PageHeader title="Dashboard" intro="Stock position at a glance. Prices in Rand." />
      <ComingSoon
        phase="Live figures arrive in Phase 5"
        items={[
          "Stock value at landed cost and at selling price",
          "Average margin and the share of stock that is imported",
          "Stock value by category and by stock partner",
          "Low and out of stock items, and prices below recommendation",
        ]}
      />
    </>
  );
}
