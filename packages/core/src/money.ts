import Decimal from "decimal.js";

Decimal.set({ precision: 40, rounding: Decimal.ROUND_HALF_UP });

export { Decimal };
export type Num = Decimal.Value;

/** Round to cents (2 decimal places), half up. */
export function cents(v: Num): Decimal {
  return new Decimal(v).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
}

/**
 * Split `total` across `weights` so the parts are whole cents and add up to
 * `total` exactly (largest-remainder method). Zero or empty weights split evenly.
 */
export function allocate(total: Num, weights: Num[]): Decimal[] {
  const t = cents(total);
  if (weights.length === 0) return [];
  let w = weights.map((x) => Decimal.max(new Decimal(x), 0));
  let sum = w.reduce((a, b) => a.plus(b), new Decimal(0));
  if (sum.isZero()) {
    w = weights.map(() => new Decimal(1));
    sum = new Decimal(weights.length);
  }
  const totalCents = t.times(100);
  const raw = w.map((x) => totalCents.times(x).div(sum));
  const floors = raw.map((r) => r.floor());
  let remainder = totalCents.minus(floors.reduce((a, b) => a.plus(b), new Decimal(0))).toNumber();
  const order = raw
    .map((r, i) => ({ i, frac: r.minus(r.floor()), w: w[i]! }))
    .sort((a, b) => b.frac.cmp(a.frac) || b.w.cmp(a.w) || a.i - b.i);
  const out = floors.slice();
  for (let k = 0; remainder > 0; k = (k + 1) % order.length, remainder--) {
    const idx = order[k]!.i;
    out[idx] = out[idx]!.plus(1);
  }
  return out.map((c) => c.div(100));
}

/** Format Rand for display: R 1 234.56 (non-breaking spaces). */
export function formatRand(v: Num, decimals = 2): string {
  const d = new Decimal(v).toDecimalPlaces(decimals, Decimal.ROUND_HALF_UP);
  const neg = d.isNegative();
  const [whole, frac] = d.abs().toFixed(decimals).split(".");
  const grouped = whole!.replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0");
  return (neg ? "−" : "") + "R\u00a0" + grouped + (frac ? "." + frac : "");
}
