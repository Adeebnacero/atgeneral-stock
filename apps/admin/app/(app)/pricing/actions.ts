"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { dbMessage, isUuid, num, text, type FormState } from "@/lib/forms";

function refresh(productIds: string[] = []) {
  revalidatePath("/pricing");
  for (const id of productIds) revalidatePath(`/products/${id}`);
}

/** Sets prices for several products at once (approving the recommended price, or keeping the current one). */
export async function setPrices(items: { product_id: string; price: number }[]): Promise<{ error?: string; count?: number }> {
  const clean = items.filter((i) => isUuid(i.product_id) && Number.isFinite(i.price) && i.price >= 0);
  if (!clean.length) return { error: "Pick at least one product with a price." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("set_prices", { p: clean });
  if (error) return { error: dbMessage(error) };
  refresh(clean.map((i) => i.product_id));
  return { count: data ?? clean.length };
}

/** The product page's pricing form: the cost to price from, minimum margin and the selling price. */
export async function saveProductPricing(_prev: FormState, form: FormData): Promise<FormState> {
  const productId = text(form, "product_id");
  const cost = num(form, "cost_override");
  const minMargin = num(form, "min_margin_pct");
  const price = num(form, "sell_price");
  const note = text(form, "note");

  const fieldErrors: Record<string, string> = {};
  if (!productId || !isUuid(productId)) return { error: "Unknown product." };
  if (Number.isNaN(cost) || (cost !== null && cost <= 0)) fieldErrors.cost_override = "Enter a cost above 0, or leave it blank to use the landed cost.";
  if (Number.isNaN(minMargin) || (minMargin !== null && (minMargin < 0 || minMargin >= 100))) fieldErrors.min_margin_pct = "Enter 0 to 99%, or leave it blank for the business default.";
  if (Number.isNaN(price) || (price !== null && price < 0)) fieldErrors.sell_price = "Enter a price of 0 or more.";
  if (note && note.length > 200) fieldErrors.note = "Keep the note under 200 characters.";
  if (Object.keys(fieldErrors).length) return { fieldErrors };

  const supabase = await createClient();
  const { error } = await supabase.rpc("set_pricing_inputs", { p_product: productId, p_cost_override: cost, p_min_margin_pct: minMargin });
  if (error) return { error: dbMessage(error) };
  // Saving with a price approves it against today's recommended price, which clears the flag.
  // An unchanged price is kept without a history row.
  if (price !== null) {
    const { error: e2 } = await supabase.rpc("set_prices", { p: [{ product_id: productId, price, note }] });
    if (e2) return { error: dbMessage(e2) };
  }
  refresh([productId]);
  return { saved: true };
}
