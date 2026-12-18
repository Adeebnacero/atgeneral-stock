"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { dbMessage, isUuid, text, type FormState } from "@/lib/forms";
import { CURRENCIES, isSacu } from "@/lib/partners";

export async function savePartner(_prev: FormState, form: FormData): Promise<FormState> {
  const id = text(form, "id");
  const name = text(form, "name");
  const kind: "local" | "import" = text(form, "kind") === "import" ? "import" : "local";
  const country = text(form, "country") ?? (kind === "local" ? "South Africa" : null);
  const currency = kind === "local" ? "ZAR" : text(form, "currency");
  const email = text(form, "email");
  const website = text(form, "website");

  const fieldErrors: Record<string, string> = {};
  if (!name) fieldErrors.name = "Give the stock partner a name.";
  if (!country) fieldErrors.country = "Which country do they ship from?";
  if (!currency || !CURRENCIES.some((c) => c.code === currency)) fieldErrors.currency = "Pick the currency they invoice in.";
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fieldErrors.email = "That email address doesn't look right.";
  if (Object.keys(fieldErrors).length) return { fieldErrors };

  const row = {
    name: name!, kind, country: country!, currency: currency!, sacu: kind === "import" && isSacu(country!),
    payment_terms: text(form, "payment_terms"), contact_name: text(form, "contact_name"), email,
    phone: text(form, "phone"), website, notes: text(form, "notes"),
  };

  const supabase = await createClient();
  if (id) {
    const { error } = await supabase.from("suppliers").update(row).eq("id", id);
    if (error) return { error: dbMessage(error, { duplicate: `You already have a stock partner called "${name}".` }) };
    revalidatePath("/partners");
    revalidatePath(`/partners/${id}`);
    return { saved: true };
  }
  const { data, error } = await supabase.from("suppliers").insert(row).select("id").single();
  if (error) return { error: dbMessage(error, { duplicate: `You already have a stock partner called "${name}".` }) };
  revalidatePath("/partners");
  redirect(`/partners/${data.id}?created=1`);
}

export async function setPartnerActive(id: string, active: boolean): Promise<{ error?: string }> {
  if (!isUuid(id)) return { error: "Unknown stock partner." };
  const supabase = await createClient();
  const { error } = await supabase.from("suppliers").update({ active }).eq("id", id);
  if (error) return { error: dbMessage(error) };
  revalidatePath("/partners");
  revalidatePath(`/partners/${id}`);
  return {};
}

export async function deletePartner(id: string): Promise<{ error?: string }> {
  if (!isUuid(id)) return { error: "Unknown stock partner." };
  const supabase = await createClient();
  const { error, count } = await supabase.from("suppliers").delete({ count: "exact" }).eq("id", id);
  if (error) return { error: dbMessage(error, { inUse: "This partner has shipments, so archive it instead." }) };
  if (!count) return { error: "That partner was already removed, or your account can't remove it." };
  revalidatePath("/partners");
  redirect("/partners");
}
