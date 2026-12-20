"use client";

import { recommendedPrice, marginPct, type RoundingRule } from "@atg/core";
import { useState } from "react";
import { Badge, Field, FormMessage, buttonClass, inputClass, pct } from "@/components/ui";
import { rand } from "@/lib/money";
import { useFormAction } from "@/lib/useFormAction";
import { saveProductPricing } from "../../pricing/actions";

export type ProductPricing = {
  productId: string; landedCost: number | null; costOverride: number | null; markup: number | null;
  minMargin: number | null; defaultMinMargin: number | null; price: number | null; recommended: number | null;
  review: "no_price" | "cost_changed" | null; rounding: RoundingRule;
};

function toNum(v: string): number | null {
  const t = v.trim().replace(/^R\s*/i, "").replace(/\s/g, "").replace(",", ".");
  if (t === "") return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

export function PricingPanel({ p, canEdit }: { p: ProductPricing; canEdit: boolean }) {
  const { state, pending, formRef, onSubmit } = useFormAction(saveProductPricing);
  const [cost, setCost] = useState(p.costOverride !== null ? String(p.costOverride) : "");
  const [price, setPrice] = useState(p.price !== null ? p.price.toFixed(2) : "");
  const [minMargin, setMinMargin] = useState(p.minMargin !== null ? String(p.minMargin) : "");

  // Live preview of what the typed cost gives.
  const costNow = toNum(cost) ?? p.landedCost;
  const recNow = costNow && costNow > 0 && p.markup !== null ? Number(recommendedPrice(costNow, p.markup, p.rounding).toFixed(2)) : null;
  const priceNow = toNum(price);
  const marginNow = priceNow && costNow ? Number(marginPct(priceNow, costNow)) : null;
  const floor = toNum(minMargin) ?? p.defaultMinMargin;
  const below = marginNow !== null && floor !== null && marginNow < floor;

  const savedCost = p.costOverride ?? p.landedCost;
  const savedMargin = p.price && savedCost ? Number(marginPct(p.price, savedCost)) : null;
  const savedFloor = p.minMargin ?? p.defaultMinMargin;
  const savedBelow = savedMargin !== null && savedFloor !== null && savedMargin < savedFloor;

  const summary = (
    <div className="grid grid-cols-3 gap-3">
      <div><p className="text-xs text-faint">Selling price</p><p className="font-display text-2xl font-bold text-strong">{rand(p.price)}</p></div>
      <div><p className="text-xs text-faint">Recommended</p><p className="font-display text-2xl font-bold text-strong">{rand(p.recommended)}</p></div>
      <div>
        <p className="text-xs text-faint">Margin</p>
        <p className={"font-display text-2xl font-bold " + (savedBelow ? "text-warn" : "text-strong")}>{pct(savedMargin)}</p>
      </div>
    </div>
  );

  if (!canEdit) {
    return (
      <div className="flex flex-col gap-3">
        {summary}
        <p className="text-sm text-muted">
          Cost {rand(savedCost)}{p.costOverride !== null ? " (owner's own)" : " (landed)"} · markup {pct(p.markup)}
        </p>
        <p className="text-xs text-faint">Only the owner can change prices.</p>
      </div>
    );
  }

  return (
    <form ref={formRef} onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      {summary}
      {p.review ? (
        <p className="flex flex-wrap items-center gap-2 text-sm text-fg2">
          <Badge tone="warn">{p.review === "no_price" ? "No price yet" : "Cost or markup changed"}</Badge>
          Save a price, or keep the current one, to clear this.
        </p>
      ) : null}
      <input type="hidden" name="product_id" value={p.productId} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Cost to price from (R)" htmlFor="cost_override" error={state.fieldErrors?.cost_override}
          hint={`Blank uses the landed cost, ${rand(p.landedCost)}.`}>
          <input id="cost_override" name="cost_override" inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value)}
            placeholder={p.landedCost !== null ? p.landedCost.toFixed(2) : "No cost yet"} className={inputClass} />
        </Field>
        <Field label="Minimum margin (%)" htmlFor="min_margin_pct" error={state.fieldErrors?.min_margin_pct}
          hint={`Blank uses the business default, ${pct(p.defaultMinMargin)}.`}>
          <input id="min_margin_pct" name="min_margin_pct" inputMode="decimal" value={minMargin} onChange={(e) => setMinMargin(e.target.value)}
            placeholder={p.defaultMinMargin !== null ? String(p.defaultMinMargin) : ""} className={inputClass} />
        </Field>
        <Field label="Selling price (R)" htmlFor="sell_price" error={state.fieldErrors?.sell_price}
          hint={marginNow !== null ? <span className={below ? "text-warn" : undefined}>Margin {pct(marginNow)}{below ? `, below your ${pct(floor)} minimum` : ""}</span> : undefined}>
          <input id="sell_price" name="sell_price" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} className={inputClass} />
        </Field>
        <Field label="Note (optional)" htmlFor="note" error={state.fieldErrors?.note} hint="Kept in the price history, e.g. “December sale”.">
          <input id="note" name="note" maxLength={200} className={inputClass} />
        </Field>
      </div>
      <FormMessage error={state.error} saved={state.saved} />
      <div className="flex flex-wrap items-center gap-2">
        <button className={buttonClass.primary} disabled={pending}>{pending ? "Saving…" : "Save pricing"}</button>
        {recNow !== null && recNow !== priceNow ? (
          <button type="button" className={buttonClass.secondary} onClick={() => setPrice(recNow.toFixed(2))}>
            Use recommended {rand(recNow)}
          </button>
        ) : null}
      </div>
      <p className="text-xs text-faint">
        Markup {pct(p.markup)}. To keep the current price after a cost change, just press Save pricing.
      </p>
    </form>
  );
}
