"use client";

import Link from "next/link";
import type { Tables } from "@atg/db";
import { Field, FormMessage, Panel, buttonClass, inputClass } from "@/components/ui";
import { useFormAction } from "@/lib/useFormAction";
import { saveCustomer } from "./actions";

export function CustomerForm({ customer, returnTo }: { customer?: Tables<"customers">; returnTo?: string }) {
  const { state, pending, formRef, onSubmit } = useFormAction(saveCustomer);
  const fe = state.fieldErrors ?? {};
  const v = (k: keyof Tables<"customers">) => (customer?.[k] == null ? "" : String(customer[k]));
  return (
    <form ref={formRef} onSubmit={onSubmit} className="max-w-[760px]">
      {customer ? <input type="hidden" name="id" value={customer.id} /> : null}
      {returnTo ? <input type="hidden" name="return_to" value={returnTo} /> : null}
      <Panel>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Customer or business name" htmlFor="name" error={fe.name}>
            <input id="name" name="name" required maxLength={160} defaultValue={v("name")} className={inputClass} autoFocus={!customer} />
          </Field>
          <Field label="Contact person" htmlFor="contact_name">
            <input id="contact_name" name="contact_name" maxLength={120} defaultValue={v("contact_name")} className={inputClass} />
          </Field>
          <Field label="Email" htmlFor="email" error={fe.email} hint="Invoices are emailed here">
            <input id="email" name="email" type="email" maxLength={254} defaultValue={v("email")} className={inputClass} />
          </Field>
          <Field label="Phone or WhatsApp" htmlFor="phone">
            <input id="phone" name="phone" type="tel" maxLength={40} defaultValue={v("phone")} className={inputClass} />
          </Field>
        </div>
        <Field label="Address" htmlFor="address">
          <textarea id="address" name="address" rows={3} maxLength={400} defaultValue={v("address")} className={inputClass + " h-auto py-2.5"} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Their VAT number" htmlFor="vat_no" hint="Only if they ask for it on the invoice">
            <input id="vat_no" name="vat_no" maxLength={40} defaultValue={v("vat_no")} className={inputClass} />
          </Field>
        </div>
        <Field label="Notes" htmlFor="notes">
          <textarea id="notes" name="notes" rows={2} maxLength={2000} defaultValue={v("notes")} className={inputClass + " h-auto py-2.5"} />
        </Field>
        <FormMessage error={state.error ?? (Object.keys(fe).length ? "Check the highlighted fields." : undefined)} saved={state.saved} />
        <div className="flex gap-2">
          <button type="submit" disabled={pending} className={buttonClass.primary}>{pending ? "Saving…" : customer ? "Save changes" : "Add customer"}</button>
          <Link href={returnTo ?? "/customers"} className={buttonClass.secondary}>{customer ? "Back" : "Cancel"}</Link>
        </div>
      </Panel>
    </form>
  );
}
