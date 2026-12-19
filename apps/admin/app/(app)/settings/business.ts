"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { dbMessage, num, text, type FormState } from "@/lib/forms";

export async function saveBusiness(_prev: FormState, form: FormData): Promise<FormState> {
  const name = text(form, "trading_name");
  const terms = num(form, "payment_terms_days");
  const valid = num(form, "quote_valid_days");
  const email = text(form, "email");
  const fieldErrors: Record<string, string> = {};
  if (!name) fieldErrors.trading_name = "Enter the business name.";
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fieldErrors.email = "That email address doesn't look right.";
  if (terms === null || Number.isNaN(terms) || !Number.isInteger(terms) || terms < 0 || terms > 365) fieldErrors.payment_terms_days = "0 to 365 days.";
  if (valid === null || Number.isNaN(valid) || !Number.isInteger(valid) || valid < 1 || valid > 365) fieldErrors.quote_valid_days = "1 to 365 days.";
  if (Object.keys(fieldErrors).length) return { fieldErrors };

  const supabase = await createClient();
  const { error, count } = await supabase.from("business_profile").update({
    trading_name: name!, legal_name: text(form, "legal_name"), registration_no: text(form, "registration_no"),
    address: text(form, "address"), email, phone: text(form, "phone"), website: text(form, "website"),
    bank_name: text(form, "bank_name"), bank_account_name: text(form, "bank_account_name"),
    bank_account_no: text(form, "bank_account_no"), bank_branch_code: text(form, "bank_branch_code"),
    payment_terms_days: terms!, quote_valid_days: valid!, invoice_footer: text(form, "invoice_footer"),
  }, { count: "exact" }).eq("id", true);
  if (error) return { error: dbMessage(error) };
  if (!count) return { error: "Only the owner can change business details." };
  revalidatePath("/settings");
  return { saved: true };
}
