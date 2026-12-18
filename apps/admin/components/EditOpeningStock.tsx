"use client";

import { useState, useTransition } from "react";
import { correctOpeningStock } from "@/app/(app)/cost/actions";
import { buttonClass, inputClass } from "./ui";

/** Inline edit of a product's opening stock: quantity and cost per item. */
export function EditOpeningStock({ productId, qty, cost, name }: { productId: string; qty: number; cost: number; name: string }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState(String(qty));
  const [c, setC] = useState(cost ? String(cost) : "");
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="min-h-10 px-1 text-sm font-medium text-acct hover:underline">
        Edit
      </button>
    );
  }
  return (
    <form
      className="flex flex-col items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        setError(undefined);
        start(async () => {
          const res = await correctOpeningStock(productId, q, c);
          if (res.error) setError(res.error);
          else setOpen(false);
        });
      }}
    >
      <div className="flex items-end gap-2">
        <label className="flex flex-col gap-1 text-xs text-faint">
          Qty
          <input value={q} onChange={(e) => setQ(e.target.value)} inputMode="numeric" aria-label={`Opening quantity of ${name}`} className={inputClass + " h-10 w-20"} autoFocus />
        </label>
        <label className="flex flex-col gap-1 text-xs text-faint">
          Cost each (R)
          <input value={c} onChange={(e) => setC(e.target.value)} inputMode="decimal" aria-label={`Cost per item of ${name}`} className={inputClass + " h-10 w-28"} />
        </label>
      </div>
      <div className="flex gap-2">
        <button type="submit" disabled={pending} className={buttonClass.primary + " min-h-10"}>{pending ? "Saving…" : "Save"}</button>
        <button type="button" onClick={() => { setOpen(false); setQ(String(qty)); setC(cost ? String(cost) : ""); setError(undefined); }} className={buttonClass.secondary + " min-h-10"}>Cancel</button>
      </div>
      {error ? <p role="alert" className="max-w-[240px] text-right text-xs text-neg">{error}</p> : null}
    </form>
  );
}
