import { Decimal, type Num } from "./money";

/** Weighted average cost after receiving stock. Negative or zero stock on hand restarts at the new cost. */
export function nextAverageCost(onHand: Num, currentAvg: Num, qtyIn: Num, unitCostIn: Num): Decimal {
  const oh = Decimal.max(new Decimal(onHand), 0);
  const q = new Decimal(qtyIn);
  if (q.lte(0)) throw new Error("Quantity received must be more than zero");
  const total = oh.plus(q);
  return oh.times(currentAvg).plus(q.times(unitCostIn)).div(total).toDecimalPlaces(4);
}
