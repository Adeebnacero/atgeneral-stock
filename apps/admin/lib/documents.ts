import { recommendedPrice } from "@atg/core";

export const PAYMENT_METHODS = [
  { id: "eft", label: "EFT" },
  { id: "cash", label: "Cash" },
  { id: "card", label: "Card" },
  { id: "other", label: "Other" },
] as const;

export function docTitle(kind: string | null): string {
  return kind === "quote" ? "Quote" : "Invoice";
}

/** Suggested selling price: average cost (or last cost when out of stock) plus the markup, rounded up to R x9.99. */
export function suggestedPrice(avgCost: number | null, lastCost: number | null, markupPct: number | null): number | null {
  const cost = avgCost && avgCost > 0 ? avgCost : lastCost;
  if (!cost || markupPct === null) return null;
  return Number(recommendedPrice(cost, markupPct).toFixed(2));
}

export function addDays(isoDate: string, days: number): string {
  const d = new Date(isoDate + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function todayInSA(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Johannesburg" });
}
