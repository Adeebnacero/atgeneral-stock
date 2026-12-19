"use client";

import type { Tables } from "@atg/db";
import { Field, FormMessage, buttonClass, inputClass } from "@/components/ui";
import { useFormAction } from "@/lib/useFormAction";
import { saveBusiness } from "./business";

export function BusinessForm({ profile }: { profile: Tables<"business_profile"> }) {
  const { state, pending, formRef, onSubmit } = useFormAction(saveBusiness);
  const fe = state.fieldErrors ?? {};
  const t = (k: keyof Tables<"business_profile">) => (profile[k] === null ? "" : String(profile[k]));
  return (
    <form ref={formRef} onSubmit={onSubmit} className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Business name on documents" htmlFor="trading_name" error={fe.trading_name}>
          <input id="trading_name" name="trading_name" required defaultValue={t("trading_name")} className={inputClass} />
        </Field>
        <Field label="Registered company name" htmlFor="legal_name" hint="Optional">
          <input id="legal_name" name="legal_name" defaultValue={t("legal_name")} className={inputClass} />
        </Field>
        <Field label="Company registration number" htmlFor="registration_no" hint="Optional">
          <input id="registration_no" name="registration_no" defaultValue={t("registration_no")} className={inputClass} />
        </Field>
        <Field label="Email" htmlFor="email" error={fe.email}>
          <input id="email" name="email" type="email" defaultValue={t("email")} className={inputClass} />
        </Field>
        <Field label="Phone" htmlFor="phone">
          <input id="phone" name="phone" type="tel" defaultValue={t("phone")} className={inputClass} />
        </Field>
        <Field label="Website" htmlFor="website">
          <input id="website" name="website" defaultValue={t("website")} className={inputClass} />
        </Field>
      </div>
      <Field label="Address" htmlFor="address">
        <textarea id="address" name="address" rows={3} defaultValue={t("address")} className={inputClass + " h-auto py-2.5"} />
      </Field>
      <h3 className="mt-2 font-display text-base font-semibold text-strong">Banking details for EFT</h3>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Bank" htmlFor="bank_name"><input id="bank_name" name="bank_name" defaultValue={t("bank_name")} className={inputClass} /></Field>
        <Field label="Account name" htmlFor="bank_account_name"><input id="bank_account_name" name="bank_account_name" defaultValue={t("bank_account_name")} className={inputClass} /></Field>
        <Field label="Account number" htmlFor="bank_account_no"><input id="bank_account_no" name="bank_account_no" inputMode="numeric" defaultValue={t("bank_account_no")} className={inputClass} /></Field>
        <Field label="Branch code" htmlFor="bank_branch_code"><input id="bank_branch_code" name="bank_branch_code" inputMode="numeric" defaultValue={t("bank_branch_code")} className={inputClass} /></Field>
      </div>
      <h3 className="mt-2 font-display text-base font-semibold text-strong">Defaults</h3>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Invoices due after (days)" htmlFor="payment_terms_days" error={fe.payment_terms_days}>
          <input id="payment_terms_days" name="payment_terms_days" inputMode="numeric" defaultValue={t("payment_terms_days")} className={inputClass} />
        </Field>
        <Field label="Quotes valid for (days)" htmlFor="quote_valid_days" error={fe.quote_valid_days}>
          <input id="quote_valid_days" name="quote_valid_days" inputMode="numeric" defaultValue={t("quote_valid_days")} className={inputClass} />
        </Field>
      </div>
      <Field label="Note at the bottom of every invoice and quote" htmlFor="invoice_footer" hint="For example: Thank you for your business. Use the invoice number as your payment reference.">
        <textarea id="invoice_footer" name="invoice_footer" rows={2} defaultValue={t("invoice_footer")} className={inputClass + " h-auto py-2.5"} />
      </Field>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className={buttonClass.primary}>{pending ? "Saving…" : "Save business details"}</button>
        <FormMessage error={state.error ?? (Object.keys(fe).length ? "Check the highlighted fields." : undefined)} saved={state.saved} />
      </div>
    </form>
  );
}
