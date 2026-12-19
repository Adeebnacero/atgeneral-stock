import type { createClient } from "@/lib/supabase/server";
import { suggestedPrice } from "@/lib/documents";

export type StockPick = { id: string; name: string; sku: string; onHand: number; price: number | null; label: string };

/** Active products with stock on hand and a suggested selling price, for pickers. */
export async function loadStockPicks(supabase: Awaited<ReturnType<typeof createClient>>): Promise<StockPick[]> {
  const [{ data: products }, { data: stock }] = await Promise.all([
    supabase.from("product_list").select("id, sku, name, effective_markup_pct").eq("status", "active").order("name"),
    supabase.from("product_stock").select("product_id, on_hand, avg_cost, last_unit_cost"),
  ]);
  const stockBy = new Map((stock ?? []).map((s) => [s.product_id, s]));
  return (products ?? []).map((p) => {
    const st = stockBy.get(p.id!);
    const onHand = st?.on_hand ?? 0;
    const price = suggestedPrice(st?.avg_cost ?? null, st?.last_unit_cost ?? null, p.effective_markup_pct);
    return { id: p.id!, name: p.name!, sku: p.sku!, onHand, price, label: `${p.name} · ${p.sku} · ${onHand} in stock` };
  });
}

