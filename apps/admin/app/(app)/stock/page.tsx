import type { Metadata } from "next";
import Link from "next/link";
import { ComingSoon, PageHeader } from "@/components/PageHeader";
import { buttonClass } from "@/components/ui";

export const metadata: Metadata = { title: "Stock on hand" };

export default function StockPage() {
  return (
    <>
      <PageHeader title="Stock on hand" intro="Quantities come from the stock movement ledger: receipts, sales, adjustments and returns.">
        <Link href="/stock/opening" className={buttonClass.secondary}>Load opening stock</Link>
      </PageHeader>
      <ComingSoon
        phase="The full stock screen arrives in Phase 3. Quantities already show on Products and Cost & import."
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
