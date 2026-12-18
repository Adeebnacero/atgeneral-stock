"use client";

import Link from "next/link";
import { useEffect, useTransition } from "react";
import { Badge, Field, FormMessage, buttonClass, inputClass } from "@/components/ui";
import { ConfirmButton } from "@/components/ConfirmButton";
import { useFormAction } from "@/lib/useFormAction";
import { linkPartner, setPreferredPartner, unlinkPartner } from "../actions";

type Link_ = { id: string; supplier_sku: string | null; last_unit_price: number | null; currency: string; preferred: boolean; supplier: { id: string; name: string; kind: string } | null };
type Partner = { id: string; name: string; currency: string };

export function PartnerLinks({ productId, links, partners }: { productId: string; links: Link_[]; partners: Partner[] }) {
  const { state, pending, formRef, onSubmit } = useFormAction(linkPartner);
  const [busy, start] = useTransition();
  const linked = new Set(links.map((l) => l.supplier?.id));
  const available = partners.filter((p) => !linked.has(p.id));
  const fe = state.fieldErrors ?? {};

  useEffect(() => {
    if (state.saved) formRef.current?.reset();
  }, [state, formRef]);

  return (
    <div className="flex flex-col gap-4">
      {links.length ? (
        <ul className="flex flex-col divide-y divide-line text-sm">
          {links.map((l) => (
            <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span className="flex flex-wrap items-center gap-2">
                {l.supplier ? <Link href={`/partners/${l.supplier.id}`} className="font-semibold text-strong hover:underline">{l.supplier.name}</Link> : null}
                {l.preferred ? <Badge tone="accent">Preferred</Badge> : null}
                {l.supplier_sku ? <span className="font-mono text-xs text-faint">Their code: {l.supplier_sku}</span> : null}
                {l.last_unit_price !== null ? <span className="text-muted">Last price {l.currency} {Number(l.last_unit_price).toFixed(2)}</span> : null}
              </span>
              <span className="flex items-center gap-2">
                {!l.preferred ? (
                  <button type="button" disabled={busy} onClick={() => start(async () => { await setPreferredPartner(l.id); })} className="min-h-11 px-1 text-sm font-medium text-acct hover:underline">Make preferred</button>
                ) : null}
                <ConfirmButton label="Unlink" confirmLabel="Unlink" action={() => unlinkPartner(l.id)} />
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-faint">No stock partners linked yet.</p>
      )}

      {available.length ? (
        <form ref={formRef} onSubmit={onSubmit} className="grid items-end gap-3 border-t border-line pt-4 sm:grid-cols-[1.4fr_1fr_1fr_auto]">
          <input type="hidden" name="product_id" value={productId} />
          <Field label="Stock partner" htmlFor="supplier_id" error={fe.supplier_id}>
            <select id="supplier_id" name="supplier_id" required defaultValue="" className={inputClass}>
              <option value="" disabled>Choose…</option>
              {available.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.currency})</option>)}
            </select>
          </Field>
          <Field label="Their product code" htmlFor="supplier_sku">
            <input id="supplier_sku" name="supplier_sku" maxLength={64} className={inputClass + " font-mono"} />
          </Field>
          <Field label="Last price (their currency)" htmlFor="last_unit_price" error={fe.last_unit_price}>
            <input id="last_unit_price" name="last_unit_price" inputMode="decimal" className={inputClass} />
          </Field>
          <button type="submit" disabled={pending} className={buttonClass.secondary}>{pending ? "Linking…" : "Link"}</button>
        </form>
      ) : partners.length === 0 ? (
        <p className="text-sm text-muted"><Link href="/partners/new" className="text-acct hover:underline">Add a stock partner</Link> to link one here.</p>
      ) : null}
      <FormMessage error={state.error} />
    </div>
  );
}
