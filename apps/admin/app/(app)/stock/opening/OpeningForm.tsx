"use client";

import { FormMessage, buttonClass, inputClass } from "@/components/ui";
import { useFormAction } from "@/lib/useFormAction";
import { saveOpeningStock } from "./actions";

type Row = { id: string; sku: string; name: string; category: string; lastPrice: string | null };

export function OpeningForm({ rows, today }: { rows: Row[]; today: string }) {
  const { state, pending, formRef, onSubmit } = useFormAction(saveOpeningStock);
  const fe = state.fieldErrors ?? {};
  return (
    <form ref={formRef} onSubmit={onSubmit} className="flex flex-col gap-4">
      <div className="-mx-5 overflow-x-auto sm:-mx-6">
        <table className="w-full min-w-[620px] text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs font-semibold tracking-wide text-faint uppercase">
              <th className="px-5 py-2.5 sm:px-6">Product</th>
              <th className="px-3 py-2.5 w-28">On the shelf</th>
              <th className="px-5 py-2.5 w-44 sm:px-6">Cost per item (R)</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-line last:border-b-0">
                <td className="px-5 py-2 sm:px-6">
                  <input type="hidden" name="product_id" value={r.id} />
                  <span className="font-medium text-strong">{r.name}</span>
                  <div className="text-xs text-faint"><span className="font-mono">{r.sku}</span> · {r.category}{r.lastPrice ? ` · last bought at ${r.lastPrice}` : ""}</div>
                </td>
                <td className="px-3 py-2">
                  <input name={`qty_${r.id}`} inputMode="numeric" aria-label={`Quantity of ${r.name}`} className={inputClass + (fe[`qty_${r.id}`] ? " border-neg" : "")} />
                  {fe[`qty_${r.id}`] ? <span className="text-xs text-neg">{fe[`qty_${r.id}`]}</span> : null}
                </td>
                <td className="px-5 py-2 sm:px-6">
                  <input name={`cost_${r.id}`} inputMode="decimal" aria-label={`Cost per item of ${r.name}`} className={inputClass + (fe[`cost_${r.id}`] ? " border-neg" : "")} />
                  {fe[`cost_${r.id}`] ? <span className="text-xs text-neg">{fe[`cost_${r.id}`]}</span> : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1.5 text-sm font-medium text-fg2">
          Counted on
          <input name="on" type="date" defaultValue={today} max={today} className={inputClass + " w-auto"} />
        </label>
        <button type="submit" disabled={pending} className={buttonClass.primary}>{pending ? "Saving…" : "Save opening stock"}</button>
      </div>
      <FormMessage error={state.error} saved={state.saved ? "Opening stock saved. Those products now show their stock and cost." : undefined} />
    </form>
  );
}
