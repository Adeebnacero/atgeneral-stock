import type { Metadata } from "next";
import { ComingSoon, PageHeader } from "@/components/PageHeader";

export const metadata: Metadata = { title: "Stock on hand" };

export default function StockPage() {
  return (
    <>
      <PageHeader title="Stock on hand" intro="Quantities come from the stock movement ledger: receipts, sales, adjustments and returns." />
      <ComingSoon
        phase="Products arrive in Phase 1, stock levels in Phase 3"
        items={[
          "Search by name, SKU or stock partner, filter by category",
          "Quantity on hand, reorder level and status for every product",
          "Quick sale entry from your phone",
          "Adjustments and stock takes",
        ]}
      />
    </>
  );
}
