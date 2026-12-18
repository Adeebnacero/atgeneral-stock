import { Decimal, type Num, allocate, cents } from "./money";

export const VAT_RATE = new Decimal("0.15");
/** SARS adds 10% of customs value when working out import VAT (not for goods from SACU countries). */
export const ATV_UPLIFT = new Decimal("0.10");

export interface ShipmentLineInput {
  id: string;
  qty: Num;
  /** Unit price on the supplier invoice, in the supplier's currency. Freight is included. */
  unitPriceForeign: Num;
  /** Customs duty rate for the product, as a percentage (e.g. 15 for 15%). */
  dutyRatePct: Num;
}

export interface ShipmentInput {
  lines: ShipmentLineInput[];
  /** Rand per unit of the invoice currency, locked for this shipment. 1 for Rand invoices. */
  fxRate: Num;
  /** Duty total from the customs bill. Omit to use the system's estimate. */
  dutyBilled?: Num | null;
  /** Import VAT total from the customs bill. Omit to use the system's estimate. */
  importVatBilled?: Num | null;
  /** Other shipment charges in Rand (clearing fee, storage), split by value. */
  otherCharges?: Num;
  /** Goods from Botswana, Eswatini, Lesotho or Namibia: no 10% uplift. */
  fromSacu?: boolean;
  /** When VAT-registered, import VAT is claimable and not part of cost. */
  vatRegistered?: boolean;
  /** Local supplier invoiced in Rand: no duty or import VAT. */
  local?: boolean;
}

export interface CostedLine {
  id: string;
  qty: Decimal;
  customsValue: Decimal;
  dutyEstimate: Decimal;
  duty: Decimal;
  importVatEstimate: Decimal;
  importVat: Decimal;
  charges: Decimal;
  landedTotal: Decimal;
  landedPerUnit: Decimal;
}

export interface CostedShipment {
  lines: CostedLine[];
  totals: {
    customsValue: Decimal;
    dutyEstimate: Decimal;
    duty: Decimal;
    importVatEstimate: Decimal;
    importVat: Decimal;
    charges: Decimal;
    landed: Decimal;
  };
  /** Billed minus estimate. Non-zero means the customs bill differs from the system's estimate. */
  dutyVariance: Decimal;
  importVatVariance: Decimal;
}

const sum = (xs: Decimal[]) => xs.reduce((a, b) => a.plus(b), new Decimal(0));

/**
 * Cost a shipment. The customs bill arrives as one total for duty and one for
 * import VAT; both are split across lines in proportion to each line's own
 * estimate, so the lines always add up to the bill to the cent.
 */
export function costShipment(input: ShipmentInput): CostedShipment {
  const fx = new Decimal(input.fxRate);
  const uplift = input.fromSacu ? new Decimal(0) : ATV_UPLIFT;
  const local = !!input.local;

  const cv = input.lines.map((l) => cents(new Decimal(l.qty).times(l.unitPriceForeign).times(fx)));
  const dutyEst = input.lines.map((l, i) =>
    local ? new Decimal(0) : cents(cv[i]!.times(l.dutyRatePct).div(100)),
  );
  const dutyEstTotal = sum(dutyEst);
  const dutyTotal = local ? new Decimal(0) : input.dutyBilled != null ? cents(input.dutyBilled) : dutyEstTotal;
  // Weight duty by each line's estimate; if every rate is 0 but duty was billed, fall back to value.
  const duty = allocate(dutyTotal, dutyEstTotal.isZero() ? cv : dutyEst);

  const vatEst = cv.map((v, i) =>
    local ? new Decimal(0) : cents(VAT_RATE.times(v.times(uplift.plus(1)).plus(duty[i]!))),
  );
  const vatEstTotal = sum(vatEst);
  const vatTotal = local ? new Decimal(0) : input.importVatBilled != null ? cents(input.importVatBilled) : vatEstTotal;
  const vat = allocate(vatTotal, vatEst);

  const charges = allocate(input.otherCharges ?? 0, cv);

  const lines: CostedLine[] = input.lines.map((l, i) => {
    const qty = new Decimal(l.qty);
    const vatInCost = input.vatRegistered ? new Decimal(0) : vat[i]!;
    const landedTotal = cv[i]!.plus(duty[i]!).plus(vatInCost).plus(charges[i]!);
    return {
      id: l.id,
      qty,
      customsValue: cv[i]!,
      dutyEstimate: dutyEst[i]!,
      duty: duty[i]!,
      importVatEstimate: vatEst[i]!,
      importVat: vat[i]!,
      charges: charges[i]!,
      landedTotal,
      landedPerUnit: qty.isZero() ? new Decimal(0) : landedTotal.div(qty).toDecimalPlaces(4),
    };
  });

  return {
    lines,
    totals: {
      customsValue: sum(cv),
      dutyEstimate: dutyEstTotal,
      duty: sum(duty),
      importVatEstimate: vatEstTotal,
      importVat: sum(vat),
      charges: sum(charges),
      landed: sum(lines.map((l) => l.landedTotal)),
    },
    dutyVariance: dutyTotal.minus(dutyEstTotal),
    importVatVariance: vatTotal.minus(vatEstTotal),
  };
}
