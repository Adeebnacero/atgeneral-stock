"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { dbMessage, isUuid, num, text, type FormState } from "@/lib/forms";

function refresh(extra?: string) {
  for (const p of ["/stock", "/stock/adjust", "/stock/counts", "/products", "/cost", "/"]) revalidatePath(p);
  if (extra) revalidatePath(extra);
}

export async function recordAdjustment(_prev: FormState, form: FormData): Promise<FormState> {
  const product = text(form, "product_id");
  const reason = text(form, "reason_id");
  const qty = num(form, "qty");
  const on = text(form, "adjusted_on");
  const fieldErrors: Record<string, string> = {};
  if (!isUuid(product)) fieldErrors.product_id = "Pick a product.";
  if (!isUuid(reason)) fieldErrors.reason_id = "Pick a reason.";
  if (qty === null || Number.isNaN(qty) || !Number.isInteger(qty) || qty <= 0) fieldErrors.qty = "Enter a whole number, 1 or more.";
  if (!on || !/^\d{4}-\d{2}-\d{2}$/.test(on)) fieldErrors.adjusted_on = "Pick a date.";
  if (Object.keys(fieldErrors).length) return { fieldErrors };
  const supabase = await createClient();
  const { error } = await supabase.rpc("record_adjustment", {
    p_product: product!, p_reason: reason!, p_qty: qty!, p_on: on!, p_note: text(form, "note"),
  });
  if (error) return { error: dbMessage(error) };
  refresh(`/products/${product}`);
  return { saved: true };
}

export async function startCount(_prev: FormState, form: FormData): Promise<FormState> {
  const category = text(form, "category_id");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("start_stock_count", {
    p_category: isUuid(category) ? category : null, p_note: text(form, "note"),
  });
  if (error) return { error: dbMessage(error, { duplicate: error.message }) };
  refresh();
  redirect(`/stock/counts/${data}`);
}

/** Saves typed-in counts. Blank means "not counted"; those lines are skipped when posting. */
export async function saveCounts(countId: string, counts: { id: string; counted: number | null }[]): Promise<{ error?: string }> {
  if (!isUuid(countId)) return { error: "Unknown stock take." };
  for (const c of counts) {
    if (!isUuid(c.id)) return { error: "Unknown line." };
    if (c.counted !== null && (!Number.isInteger(c.counted) || c.counted < 0)) return { error: "Counts must be whole numbers, 0 or more." };
  }
  const supabase = await createClient();
  for (const c of counts) {
    const { error } = await supabase.from("stock_count_lines").update({ counted: c.counted }).eq("id", c.id).eq("count_id", countId);
    if (error) return { error: dbMessage(error) };
  }
  revalidatePath(`/stock/counts/${countId}`);
  return {};
}

export async function postCount(countId: string, on: string): Promise<{ error?: string; changed?: number }> {
  if (!isUuid(countId)) return { error: "Unknown stock take." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("post_stock_count", { p_count: countId, p_on: on });
  if (error) return { error: dbMessage(error) };
  refresh(`/stock/counts/${countId}`);
  return { changed: data ?? 0 };
}

export async function cancelCount(countId: string): Promise<{ error?: string }> {
  if (!isUuid(countId)) return { error: "Unknown stock take." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_stock_count", { p_count: countId });
  if (error) return { error: dbMessage(error) };
  refresh(`/stock/counts/${countId}`);
  return {};
}
