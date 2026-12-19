"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { dbMessage, isUuid, text, type FormState } from "@/lib/forms";

export async function saveCustomer(_prev: FormState, form: FormData): Promise<FormState> {
  const id = text(form, "id");
  const name = text(form, "name");
  const email = text(form, "email");
  const fieldErrors: Record<string, string> = {};
  if (!name) fieldErrors.name = "Enter the customer's name.";
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fieldErrors.email = "That email address doesn't look right.";
  if (Object.keys(fieldErrors).length) return { fieldErrors };

  const row = {
    name: name!, contact_name: text(form, "contact_name"), email, phone: text(form, "phone"),
    address: text(form, "address"), vat_no: text(form, "vat_no"), notes: text(form, "notes"),
  };
  const supabase = await createClient();
  if (id) {
    const { error } = await supabase.from("customers").update(row).eq("id", id);
    if (error) return { error: dbMessage(error) };
    revalidatePath("/customers");
    revalidatePath(`/customers/${id}`);
    return { saved: true };
  }
  const { data, error } = await supabase.from("customers").insert(row).select("id").single();
  if (error) return { error: dbMessage(error) };
  revalidatePath("/customers");
  const back = text(form, "return_to");
  redirect(back && back.startsWith("/invoices/") ? back : `/customers/${data.id}`);
}

export async function deleteCustomer(id: string): Promise<{ error?: string }> {
  if (!isUuid(id)) return { error: "Unknown customer." };
  const supabase = await createClient();
  const { error } = await supabase.from("customers").delete().eq("id", id);
  if (error) return { error: dbMessage(error) };
  revalidatePath("/customers");
  redirect("/customers");
}
