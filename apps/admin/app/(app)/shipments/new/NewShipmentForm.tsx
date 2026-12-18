"use client";

import Link from "next/link";
import { Field, FormMessage, Panel, buttonClass, inputClass } from "@/components/ui";
import { useFormAction } from "@/lib/useFormAction";
import { createShipment } from "../actions";

export function NewShipmentForm({ partners, today }: { partners: { id: string; name: string; kind: string; currency: string }[]; today: string }) {
  const { state, pending, formRef, onSubmit } = useFormAction(createShipment);
  const fe = state.fieldErrors ?? {};
  if (!partners.length) {
    return (
      <Panel title="Add a stock partner first">
        <p className="text-sm text-muted">A shipment is an invoice from one of your stock partners.</p>
        <Link href="/partners/new" className={buttonClass.primary + " self-start"}>Add a stock partner</Link>
      </Panel>
    );
  }
  return (
    <form ref={formRef} onSubmit={onSubmit} className="max-w-[640px]">
      <Panel>
        <Field label="Stock partner" htmlFor="supplier_id" error={fe.supplier_id}>
          <select id="supplier_id" name="supplier_id" required defaultValue="" className={inputClass}>
            <option value="" disabled>Choose…</option>
            {partners.map((p) => (
              <option key={p.id} value={p.id}>{p.name} · {p.kind === "import" ? `import, ${p.currency}` : "local"}</option>
            ))}
          </select>
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Their invoice or order number" htmlFor="invoice_no">
            <input id="invoice_no" name="invoice_no" maxLength={64} className={inputClass} />
          </Field>
          <Field label="Invoice date" htmlFor="invoice_date" error={fe.invoice_date}>
            <input id="invoice_date" name="invoice_date" type="date" defaultValue={today} className={inputClass} />
          </Field>
        </div>
        <Field label="Notes" htmlFor="notes">
          <textarea id="notes" name="notes" rows={2} maxLength={2000} className={inputClass + " h-auto py-2.5"} />
        </Field>
        <FormMessage error={state.error} />
        <div className="flex gap-2">
          <button type="submit" disabled={pending} className={buttonClass.primary}>{pending ? "Creating…" : "Create and add items"}</button>
          <Link href="/shipments" className={buttonClass.secondary}>Cancel</Link>
        </div>
      </Panel>
    </form>
  );
}
