"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { dbMessage, isUuid, type FormState } from "@/lib/forms";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export async function saveOpeningStock(_prev: FormState, form: FormData): Promise<FormState> {
  const on = String(form.get("on") ?? "");
  if (!DATE.test(on)) return { error: "Pick the date you counted the stock." };

  const lines: { product_id: string; qty: number; unit_cost: number }[] = [];
  const fieldErrors: Record<string, string> = {};
  for (const id of form.getAll("product_id").map(String)) {
    if (!isUuid(id)) continue;
    const qtyText = String(form.get(`qty_${id}`) ?? "").trim();
    const costText = String(form.get(`cost_${id}`) ?? "").trim().replace(/^R\s*/i, "").replace(/\s/g, "").replace(",", ".");
    if (!qtyText && !costText) continue;
    const qty = Number(qtyText);
    const cost = Number(costText);
    if (!Number.isInteger(qty) || qty <= 0) { fieldErrors[`qty_${id}`] = "Whole number"; continue; }
    if (!costText || !Number.isFinite(cost) || cost < 0) { fieldErrors[`cost_${id}`] = "Enter a cost"; continue; }
    lines.push({ product_id: id, qty, unit_cost: cost });
  }
  if (Object.keys(fieldErrors).length) return { fieldErrors, error: "Some rows need fixing." };
  if (!lines.length) return { error: "Enter a quantity and cost for at least one product." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("record_opening_stock", { p_lines: lines, p_on: on });
  if (error) return { error: dbMessage(error) };
  revalidatePath("/stock/opening");
  revalidatePath("/products");
  revalidatePath("/cost");
  return { saved: true };
}
