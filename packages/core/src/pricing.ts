import { Decimal, type Num } from "./money";

export type RoundingRule = "x9.99" | "none";

/** Round up to the next price ending in 9.99 (e.g. 905.54 → 909.99, 99.99 stays 99.99). */
export function roundUpToX999(v: Num): Decimal {
  const d = new Decimal(v);
  if (d.lte(0)) return new Decimal(0);
  return d.plus("0.01").div(10).ceil().times(10).minus("0.01");
}

export function recommendedPrice(cost: Num, markupPct: Num, rounding: RoundingRule = "x9.99"): Decimal {
  const raw = new Decimal(cost).times(new Decimal(markupPct).div(100).plus(1));
  return rounding === "x9.99" ? roundUpToX999(raw) : raw.toDecimalPlaces(2, Decimal.ROUND_UP);
}

/** Gross margin as a percentage of the selling price. */
export function marginPct(price: Num, cost: Num): Decimal {
  const p = new Decimal(price);
  if (p.isZero()) return new Decimal(0);
  return p.minus(cost).div(p).times(100).toDecimalPlaces(2);
}

/** Markup as a percentage of cost. */
export function markupPct(price: Num, cost: Num): Decimal {
  const c = new Decimal(cost);
  if (c.isZero()) return new Decimal(0);
  return new Decimal(price).minus(c).div(c).times(100).toDecimalPlaces(2);
}
