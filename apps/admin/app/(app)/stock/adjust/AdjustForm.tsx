"use client";

import { useState } from "react";
import { Field, FormMessage, buttonClass, inputClass } from "@/components/ui";
import type { StockPick } from "@/lib/productPicks";
import { useFormAction } from "@/lib/useFormAction";
import { recordAdjustment } from "../actions";

type Reason = { id: string; name: string; direction: "in" | "out" };

export function AdjustForm({ products, reasons, today, initialProduct }: {
  products: StockPick[]; reasons: Reason[]; today: string; initialProduct?: string;
}) {
  const { state, pending, formRef, onSubmit } = useFormAction(recordAdjustment);
  const [product, setProduct] = useState(initialProduct ?? "");
  const [reason, setReason] = useState("");
  const fe = state.fieldErrors ?? {};
  const p = products.find((x) => x.id === product);
  const r = reasons.find((x) => x.id === reason);

  // After a save: clear the form but keep the product, so several adjustments can be entered in a row.
  const [seen, setSeen] = useState(state);
  const [round, setRound] = useState(0);
  if (seen !== state) {
    setSeen(state);
    if (state.saved) { setReason(""); setRound((n) => n + 1); }
  }

  return (
    <form ref={formRef} onSubmit={onSubmit} className="flex flex-col gap-4">
      <Field label="Product" htmlFor="product_id" error={fe.product_id} hint={p ? `${p.onHand} on hand now` : undefined}>
        <select id="product_id" name="product_id" value={product} onChange={(e) => setProduct(e.target.value)} className={inputClass}>
          <option value="">Choose a product…</option>
          {products.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
        </select>
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Reason" htmlFor="reason_id" error={fe.reason_id} hint={r ? (r.direction === "out" ? "Takes stock off" : "Adds stock back, at the current average cost") : undefined}>
          <select id="reason_id" name="reason_id" value={reason} onChange={(e) => setReason(e.target.value)} className={inputClass}>
            <option value="">Choose a reason…</option>
            <optgroup label="Takes stock off">
              {reasons.filter((x) => x.direction === "out").map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </optgroup>
            <optgroup label="Adds stock">
              {reasons.filter((x) => x.direction === "in").map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </optgroup>
          </select>
        </Field>
        <Field label="Quantity" htmlFor="qty" error={fe.qty}>
          <input key={`q${round}`} id="qty" name="qty" inputMode="numeric" className={inputClass} />
        </Field>
        <Field label="Date" htmlFor="adjusted_on" error={fe.adjusted_on}>
          <input id="adjusted_on" name="adjusted_on" type="date" defaultValue={today} max={today} className={inputClass} />
        </Field>
        <Field label="Note (optional)" htmlFor="note">
          <input key={`n${round}`} id="note" name="note" maxLength={500} className={inputClass} />
        </Field>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className={buttonClass.primary}>{pending ? "Saving…" : "Record adjustment"}</button>
        <FormMessage error={state.error} saved={state.saved ? "Adjustment recorded." : undefined} />
      </div>
    </form>
  );
}
