"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { dbMessage, isUuid, num, text, type FormState } from "@/lib/forms";

export async function saveCategory(_prev: FormState, form: FormData): Promise<FormState> {
  const id = text(form, "id");
  const name = text(form, "name");
  const parentId = text(form, "parent_id");
  const markup = num(form, "markup_pct");
  const duty = num(form, "default_duty_pct");

  const fieldErrors: Record<string, string> = {};
  if (!name) fieldErrors.name = "Give the category a name.";
  else if (name.length > 80) fieldErrors.name = "Keep the name under 80 characters.";
  if (parentId && !isUuid(parentId)) fieldErrors.parent_id = "Pick a category from the list.";
  if (Number.isNaN(markup) || (markup !== null && (markup < 0 || markup > 1000))) fieldErrors.markup_pct = "Enter a markup between 0 and 1000%.";
  else if (!parentId && markup === null) fieldErrors.markup_pct = "Top-level categories need a markup. Sub-categories can use their parent's.";
  if (Number.isNaN(duty) || (duty !== null && (duty < 0 || duty > 100))) fieldErrors.default_duty_pct = "Enter a duty rate between 0 and 100%.";
  if (Object.keys(fieldErrors).length) return { fieldErrors };

  const row = { name: name!, parent_id: parentId, markup_pct: markup, default_duty_pct: duty };
  const supabase = await createClient();
  const { error } = id
    ? await supabase.from("categories").update(row).eq("id", id)
    : await supabase.from("categories").insert(row);

  if (error) {
    return { error: dbMessage(error, { duplicate: `There's already a category called "${name}" in that spot.` }) };
  }
  revalidatePath("/categories");
  revalidatePath("/products");
  return { saved: true };
}

export async function deleteCategory(id: string): Promise<{ error?: string }> {
  if (!isUuid(id)) return { error: "Unknown category." };
  const supabase = await createClient();
  const { error, count } = await supabase.from("categories").delete({ count: "exact" }).eq("id", id);
  if (error) {
    return { error: dbMessage(error, { inUse: "Move its products and sub-categories somewhere else first." }) };
  }
  if (!count) return { error: "That category was already removed, or your account can't remove it." };
  revalidatePath("/categories");
  revalidatePath("/products");
  return {};
}
