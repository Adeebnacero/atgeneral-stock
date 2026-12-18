import { formatRand } from "@atg/core";

/** R 1 234.56, or a dash when there's no value. */
export function rand(v: number | string | null | undefined, decimals = 2): string {
  if (v === null || v === undefined || v === "") return "—";
  return formatRand(v, decimals);
}

/** An amount in a supplier's currency: USD 1 234.50. */
export function money(v: number | string | null | undefined, currency: string): string {
  if (v === null || v === undefined || v === "") return "—";
  if (currency === "ZAR") return rand(v);
  const n = Number(v);
  return `${currency} ${n.toLocaleString("en-ZA", { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`;
}

export function date(v: string | null | undefined): string {
  if (!v) return "—";
  return new Date(v.length === 10 ? v + "T00:00:00" : v).toLocaleDateString("en-ZA", { day: "numeric", month: "short", year: "numeric" });
}
