import { describe, expect, it } from "vitest";
import {
  allocate, costShipment, formatRand, marginPct, nextAverageCost, recommendedPrice, roundUpToX999,
} from "../index";

const s = (d: { toFixed: (n: number) => string }) => d.toFixed(2);

describe("allocate", () => {
  it("splits to the cent and sums exactly", () => {
    const parts = allocate("100.00", [1, 1, 1]);
    expect(parts.map(s)).toEqual(["33.34", "33.33", "33.33"]);
  });
  it("splits evenly when all weights are zero", () => {
    expect(allocate(10, [0, 0]).map(s)).toEqual(["5.00", "5.00"]);
  });
});

describe("costShipment", () => {
  it("matches the worked example: cordless drill, USD 24 at R18.20, 15% duty", () => {
    const r = costShipment({ fxRate: "18.20", lines: [{ id: "drill", qty: 1, unitPriceForeign: 24, dutyRatePct: 15 }] });
    const l = r.lines[0]!;
    expect(s(l.customsValue)).toBe("436.80");
    expect(s(l.duty)).toBe("65.52");
    expect(s(l.importVat)).toBe("81.90"); // 15% × (436.80 × 1.10 + 65.52)
    expect(s(l.landedPerUnit)).toBe("584.22");
  });

  it("splits one customs bill across lines and adds up exactly", () => {
    const r = costShipment({
      fxRate: "18.20",
      dutyBilled: "1000.00",
      importVatBilled: "2500.00",
      otherCharges: "450.00",
      lines: [
        { id: "a", qty: 10, unitPriceForeign: 24, dutyRatePct: 15 },
        { id: "b", qty: 5, unitPriceForeign: "11.80", dutyRatePct: 20 },
        { id: "c", qty: 3, unitPriceForeign: "9.50", dutyRatePct: 0 },
      ],
    });
    expect(s(r.totals.duty)).toBe("1000.00");
    expect(s(r.totals.importVat)).toBe("2500.00");
    expect(s(r.totals.charges)).toBe("450.00");
    expect(r.lines[2]!.duty.isZero()).toBe(true); // zero-rated line carries no duty
    const landed = r.lines.reduce((t, l) => t.plus(l.landedTotal), r.totals.landed.minus(r.totals.landed));
    expect(s(landed)).toBe(s(r.totals.customsValue.plus(1000).plus(2500).plus(450)));
    expect(r.dutyVariance.isZero()).toBe(false);
  });

  it("leaves import VAT out of cost when VAT-registered", () => {
    const r = costShipment({ fxRate: 1, vatRegistered: true, lines: [{ id: "x", qty: 1, unitPriceForeign: 100, dutyRatePct: 10 }] });
    expect(s(r.lines[0]!.landedPerUnit)).toBe("110.00");
    expect(s(r.lines[0]!.importVat)).toBe("18.00");
  });

  it("drops the 10% uplift for SACU goods", () => {
    const r = costShipment({ fxRate: 1, fromSacu: true, lines: [{ id: "x", qty: 1, unitPriceForeign: 100, dutyRatePct: 0 }] });
    expect(s(r.lines[0]!.importVat)).toBe("15.00");
  });

  it("charges no duty or import VAT for local suppliers", () => {
    const r = costShipment({ fxRate: 1, local: true, lines: [{ id: "x", qty: 2, unitPriceForeign: 145, dutyRatePct: 20 }] });
    expect(s(r.lines[0]!.landedPerUnit)).toBe("145.00");
  });
});

describe("average cost", () => {
  it("blends old and new stock", () => {
    expect(s(nextAverageCost(10, 100, 10, 120))).toBe("110.00");
  });
  it("restarts when stock on hand is zero or negative", () => {
    expect(s(nextAverageCost(-2, 100, 5, 80))).toBe("80.00");
  });
});

describe("pricing", () => {
  it("rounds up to the next x9.99", () => {
    expect(s(roundUpToX999("905.54"))).toBe("909.99");
    expect(s(roundUpToX999("99.99"))).toBe("99.99");
    expect(s(roundUpToX999("100"))).toBe("109.99");
  });
  it("recommends the drill at R909.99 with a 55% markup", () => {
    expect(s(recommendedPrice("584.22", 55))).toBe("909.99");
  });
  it("works out margin", () => {
    expect(s(marginPct(200, 150))).toBe("25.00");
  });
  it("formats Rand", () => {
    expect(formatRand("1369.99")).toBe("R\u00a01\u00a0369.99");
  });
});
