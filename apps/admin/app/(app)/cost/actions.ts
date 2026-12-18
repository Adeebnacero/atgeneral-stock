"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { dbMessage, isUuid } from "@/lib/forms";

export async function correctOpeningStock(productId: string, qtyText: string, costText: string): Promise<{ error?: string }> {
  if (!isUuid(productId)) return { error: "Unknown product." };
  const qty = Number(qtyText.trim());
  const cost = Number(costText.trim().replace(/^R\s*/i, "").replace(/\s/g, "").replace(",", "."));
  if (!Number.isInteger(qty) || qty < 0) return { error: "Quantity must be a whole number, 0 or more." };
  if (qty > 0 && (!costText.trim() || !Number.isFinite(cost) || cost < 0)) return { error: "Enter a cost per item." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("correct_opening_stock", { p_product_id: productId, p_qty: qty, p_unit_cost: qty > 0 ? cost : 0 });
  if (error) return { error: dbMessage(error) };
  revalidatePath("/cost");
  revalidatePath("/products");
  revalidatePath(`/products/${productId}`);
  return {};
}
