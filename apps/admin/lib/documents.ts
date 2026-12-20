export const PAYMENT_METHODS = [
  { id: "eft", label: "EFT" },
  { id: "cash", label: "Cash" },
  { id: "card", label: "Card" },
  { id: "other", label: "Other" },
] as const;

export function docTitle(kind: string | null): string {
  return kind === "quote" ? "Quote" : "Invoice";
}

export function addDays(isoDate: string, days: number): string {
  const d = new Date(isoDate + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function todayInSA(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Johannesburg" });
}
