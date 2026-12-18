"use client";

import Link from "next/link";
import { useState } from "react";
import { Field, FormMessage, Panel, buttonClass, inputClass } from "@/components/ui";
import type { Tables } from "@atg/db";
import { COUNTRIES, CURRENCIES, isSacu } from "@/lib/partners";
import { useFormAction } from "@/lib/useFormAction";
import { savePartner } from "./actions";

export function PartnerForm({ partner }: { partner?: Tables<"suppliers"> }) {
  const { state, pending, formRef, onSubmit } = useFormAction(savePartner);
  const [kind, setKind] = useState<"local" | "import">(partner?.kind ?? "local");
  const [country, setCountry] = useState(partner?.country ?? "South Africa");
  const fe = state.fieldErrors ?? {};

  return (
    <form ref={formRef} onSubmit={onSubmit} className="flex max-w-[900px] flex-col gap-5">
      {partner ? <input type="hidden" name="id" value={partner.id} /> : null}
      <Panel title="Stock partner">
        <Field label="Name" htmlFor="name" error={fe.name}>
          <input id="name" name="name" required maxLength={120} defaultValue={partner?.name ?? ""} className={inputClass} autoFocus={!partner} />
        </Field>

        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1.5 text-sm font-medium text-fg2">Where they are</legend>
          <div role="radiogroup" className="grid gap-2 sm:grid-cols-2">
            {([
              ["local", "Local", "Buys in Rand. No customs."],
              ["import", "Import", "Overseas. Exchange rate and customs duty apply."],
            ] as const).map(([value, label, note]) => (
              <label key={value} className={"flex cursor-pointer flex-col gap-0.5 rounded-lg border-2 p-3 " + (kind === value ? "border-accent bg-sel" : "border-line2")}>
                <span className="flex items-center gap-2 text-sm font-semibold text-strong">
                  <input type="radio" name="kind" value={value} checked={kind === value} onChange={() => {
                    setKind(value);
                    if (value === "local") setCountry("South Africa");
                    else if (country === "South Africa") setCountry("");
                  }} className="accent-[var(--atg-accent)]" />
                  {label}
                </span>
                <span className="pl-6 text-xs text-faint">{note}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Country" htmlFor="country" error={fe.country}
            hint={kind === "import" && isSacu(country) ? "Customs union country: no 10% uplift on import VAT." : undefined}
          >
            <input id="country" name="country" list="countries" required value={country} onChange={(e) => setCountry(e.target.value)} className={inputClass} />
            <datalist id="countries">{COUNTRIES.map((c) => <option key={c} value={c} />)}</datalist>
          </Field>
          <Field label="Invoice currency" htmlFor="currency" error={fe.currency} hint={kind === "local" ? "Local partners are always in Rand." : undefined}>
            {kind === "local" ? (
              <input id="currency" value="Rand (ZAR)" disabled className={inputClass} />
            ) : (
              <select id="currency" name="currency" defaultValue={partner?.currency && partner.currency !== "ZAR" ? partner.currency : "USD"} className={inputClass}>
                {CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}
              </select>
            )}
          </Field>
        </div>
        <Field label="Payment terms" htmlFor="payment_terms" hint="For example: 50% deposit, balance before shipping">
          <input id="payment_terms" name="payment_terms" maxLength={120} defaultValue={partner?.payment_terms ?? ""} className={inputClass} />
        </Field>
      </Panel>

      <Panel title="Contact">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Contact person" htmlFor="contact_name">
            <input id="contact_name" name="contact_name" maxLength={120} defaultValue={partner?.contact_name ?? ""} className={inputClass} />
          </Field>
          <Field label="Phone or WhatsApp" htmlFor="phone">
            <input id="phone" name="phone" type="tel" maxLength={40} defaultValue={partner?.phone ?? ""} className={inputClass} />
          </Field>
          <Field label="Email" htmlFor="email" error={fe.email}>
            <input id="email" name="email" type="email" maxLength={254} defaultValue={partner?.email ?? ""} className={inputClass} />
          </Field>
          <Field label="Website or store link" htmlFor="website">
            <input id="website" name="website" maxLength={254} defaultValue={partner?.website ?? ""} className={inputClass} />
          </Field>
        </div>
        <Field label="Notes" htmlFor="notes">
          <textarea id="notes" name="notes" rows={3} maxLength={2000} defaultValue={partner?.notes ?? ""} className={inputClass + " h-auto py-2.5"} />
        </Field>
      </Panel>

      <FormMessage error={state.error ?? (Object.keys(fe).length ? "Check the highlighted fields." : undefined)} saved={state.saved} />
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={pending} className={buttonClass.primary}>
          {pending ? "Saving…" : partner ? "Save changes" : "Add stock partner"}
        </button>
        <Link href="/partners" className={buttonClass.secondary}>{partner ? "Back to list" : "Cancel"}</Link>
      </div>
    </form>
  );
}
