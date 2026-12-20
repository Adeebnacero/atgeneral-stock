"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Badge, FormMessage, buttonClass, pct } from "@/components/ui";
import { rand } from "@/lib/money";
import { setPrices } from "./actions";

export type PricingRow = {
  id: string; name: string; sku: string; category: string;
  landedCost: number | null; pricingCost: number | null; costIsCustom: boolean;
  markup: number | null; markupIsCustom: boolean; recommended: number | null; price: number | null;
  margin: number | null; minMargin: number | null; review: "no_price" | "cost_changed" | null; below: boolean;
};

export function PricingTable({ rows, canEdit }: { rows: PricingRow[]; canEdit: boolean }) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [message, setMessage] = useState<{ error?: string; saved?: string }>({});
  const [pending, start] = useTransition();

  const approvable = rows.filter((r) => r.recommended !== null);
  const picked = approvable.filter((r) => selected.has(r.id));
  const flagged = approvable.filter((r) => r.review);

  function run(items: { product_id: string; price: number }[], done: string) {
    setMessage({});
    start(async () => {
      const res = await setPrices(items);
      if (res.error) setMessage({ error: res.error });
      else { setMessage({ saved: done }); setSelected(new Set()); }
    });
  }
  const toggle = (id: string) => setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const approve = (list: PricingRow[]) =>
    run(list.map((r) => ({ product_id: r.id, price: r.recommended! })), `${list.length === 1 ? "Price" : `${list.length} prices`} updated.`);

  return (
    <div className="flex flex-col gap-4">
      {canEdit ? (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={buttonClass.primary} disabled={pending || !picked.length} onClick={() => approve(picked)}>
            {pending ? "Saving…" : `Use the recommended price${picked.length ? ` (${picked.length})` : ""}`}
          </button>
          {flagged.length ? (
            <button type="button" className={buttonClass.secondary} disabled={pending}
              onClick={() => setSelected(new Set(flagged.map((r) => r.id)))}>
              Select the {flagged.length} flagged
            </button>
          ) : null}
          {selected.size ? <button type="button" className={buttonClass.link + " px-2"} onClick={() => setSelected(new Set())}>Clear selection</button> : null}
        </div>
      ) : null}
      <FormMessage error={message.error} saved={message.saved} />
      <div className="-mx-5 overflow-x-auto sm:-mx-6">
        <table className="w-full min-w-[880px] text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs font-semibold tracking-wide text-faint uppercase">
              {canEdit ? (
                <th className="w-10 pl-5 sm:pl-6">
                  <input type="checkbox" aria-label="Select all"
                    checked={approvable.length > 0 && picked.length === approvable.length}
                    onChange={(e) => setSelected(e.target.checked ? new Set(approvable.map((r) => r.id)) : new Set())} />
                </th>
              ) : null}
              <th className={canEdit ? "px-3 py-2.5" : "px-5 py-2.5 sm:px-6"}>Product</th>
              <th className="px-3 py-2.5 text-right">Cost</th>
              <th className="px-3 py-2.5 text-right">Markup</th>
              <th className="px-3 py-2.5 text-right">Recommended</th>
              <th className="px-3 py-2.5 text-right">Current price</th>
              <th className="px-3 py-2.5 text-right">Difference</th>
              <th className="px-3 py-2.5 text-right">Margin</th>
              <th className="px-5 py-2.5 sm:px-6"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const diff = r.recommended !== null && r.price !== null ? Math.round((r.recommended - r.price) * 100) / 100 : null;
              return (
                <tr key={r.id} className="border-b border-line align-top last:border-b-0 hover:bg-hover">
                  {canEdit ? (
                    <td className="pt-3.5 pl-5 sm:pl-6">
                      <input type="checkbox" aria-label={`Select ${r.name}`} disabled={r.recommended === null}
                        checked={selected.has(r.id)} onChange={() => toggle(r.id)} />
                    </td>
                  ) : null}
                  <td className={canEdit ? "px-3 py-2.5" : "px-5 py-2.5 sm:px-6"}>
                    <Link href={`/products/${r.id}`} className="font-semibold text-strong hover:underline">{r.name}</Link>
                    <div className="text-xs text-faint">{r.sku} · {r.category}</div>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {r.review === "no_price" ? <Badge tone="warn">No price yet</Badge> : null}
                      {r.review === "cost_changed" ? <Badge tone="warn">Cost or markup changed</Badge> : null}
                      {r.below ? <Badge tone="warn">Below {pct(r.minMargin)} margin</Badge> : null}
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    {rand(r.pricingCost)}
                    {r.costIsCustom ? <div className="text-xs text-faint">Your cost · landed {rand(r.landedCost)}</div> : null}
                  </td>
                  <td className="px-3 py-2.5 text-right text-muted">
                    {pct(r.markup)}
                    {r.markupIsCustom ? <div className="text-xs text-faint">Product&apos;s own</div> : null}
                  </td>
                  <td className="px-3 py-2.5 text-right font-semibold text-strong">{rand(r.recommended)}</td>
                  <td className="px-3 py-2.5 text-right font-semibold text-strong">{rand(r.price)}</td>
                  <td className={"px-3 py-2.5 text-right " + (diff === null || diff === 0 ? "text-faint" : diff > 0 ? "text-warn" : "text-muted")}>
                    {diff === null ? "—" : diff === 0 ? "Same" : `${diff > 0 ? "+" : "−"}${rand(Math.abs(diff))}`}
                  </td>
                  <td className={"px-3 py-2.5 text-right " + (r.below ? "font-semibold text-warn" : "text-muted")}>{pct(r.margin)}</td>
                  <td className="px-5 py-2.5 text-right whitespace-nowrap sm:px-6">
                    {canEdit && r.review && r.recommended !== null ? (
                      <span className="inline-flex gap-3">
                        <button type="button" disabled={pending} className={buttonClass.link} onClick={() => approve([r])}>Use {rand(r.recommended)}</button>
                        {r.price !== null ? (
                          <button type="button" disabled={pending} className={buttonClass.link}
                            onClick={() => run([{ product_id: r.id, price: r.price! }], `Kept ${rand(r.price)} for ${r.name}.`)}>
                            Keep
                          </button>
                        ) : null}
                      </span>
                    ) : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
