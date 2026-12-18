"use client";

import { Field, FormMessage, Panel, buttonClass, inputClass } from "@/components/ui";
import type { Tables } from "@atg/db";
import { useFormAction } from "@/lib/useFormAction";
import { updateShipment } from "../actions";

export function DetailsForm({ shipment, foreignTotal, locked }: { shipment: Tables<"shipments">; foreignTotal: number; locked: boolean }) {
  const { state, pending, formRef, onSubmit } = useFormAction(updateShipment);
  const fe = state.fieldErrors ?? {};
  const foreign = shipment.currency !== "ZAR";
  const rate = foreign && shipment.rand_paid && foreignTotal > 0 ? shipment.rand_paid / foreignTotal : null;
  const v = (n: number | null) => (n === null ? "" : String(n));

  return (
    <form ref={formRef} onSubmit={onSubmit} className="flex flex-col gap-5">
      <input type="hidden" name="id" value={shipment.id} />
      <fieldset disabled={locked} className="flex flex-col gap-5">
        <Panel title="Invoice">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Invoice or order number" htmlFor="invoice_no">
              <input id="invoice_no" name="invoice_no" maxLength={64} defaultValue={shipment.invoice_no ?? ""} className={inputClass} />
            </Field>
            <Field label="Invoice date" htmlFor="invoice_date" error={fe.invoice_date}>
              <input id="invoice_date" name="invoice_date" type="date" defaultValue={shipment.invoice_date ?? ""} className={inputClass} />
            </Field>
          </div>
          {foreign ? (
            <Field label="Rand you paid for this invoice" htmlFor="rand_paid" error={fe.rand_paid}
              hint={rate ? `Works out at R${rate.toFixed(4)} per ${shipment.currency}. Bank fees included if you add them in.` : "From your bank or card statement. The system spreads it across the items by value."}>
              <input id="rand_paid" name="rand_paid" inputMode="decimal" defaultValue={v(shipment.rand_paid)} placeholder="R" className={inputClass} />
            </Field>
          ) : null}
        </Panel>

        {shipment.is_import ? (
          <Panel title="Customs bill" intro="Enter this when the goods are at customs. Use 0 for anything that wasn't charged.">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Customs duty (R)" htmlFor="duty_billed" error={fe.duty_billed}>
                <input id="duty_billed" name="duty_billed" inputMode="decimal" defaultValue={v(shipment.duty_billed)} className={inputClass} />
              </Field>
              <Field label="Import VAT (R)" htmlFor="import_vat_billed" error={fe.import_vat_billed}>
                <input id="import_vat_billed" name="import_vat_billed" inputMode="decimal" defaultValue={v(shipment.import_vat_billed)} className={inputClass} />
              </Field>
              <Field label="Other fees on the bill (R)" htmlFor="other_charges" error={fe.other_charges} hint="Clearing or courier fees. Spread by value.">
                <input id="other_charges" name="other_charges" inputMode="decimal" defaultValue={shipment.other_charges ? String(shipment.other_charges) : ""} className={inputClass} />
              </Field>
              <Field label="Customs entry or waybill number" htmlFor="customs_entry_no">
                <input id="customs_entry_no" name="customs_entry_no" maxLength={64} defaultValue={shipment.customs_entry_no ?? ""} className={inputClass} />
              </Field>
            </div>
          </Panel>
        ) : null}

        <Panel>
          <Field label="Notes" htmlFor="notes">
            <textarea id="notes" name="notes" rows={2} maxLength={2000} defaultValue={shipment.notes ?? ""} className={inputClass + " h-auto py-2.5"} />
          </Field>
          {!locked ? (
            <div className="flex flex-wrap items-center gap-3">
              <button type="submit" disabled={pending} className={buttonClass.primary}>{pending ? "Saving…" : "Save"}</button>
              <FormMessage error={state.error ?? (Object.keys(fe).length ? "Check the highlighted fields." : undefined)} saved={state.saved} />
            </div>
          ) : null}
        </Panel>
      </fieldset>
    </form>
  );
}
