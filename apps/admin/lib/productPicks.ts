import type { createClient } from "@/lib/supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;

export type StockPick = { id: string; name: string; sku: string; onHand: number; price: number | null; label: string };

/**
 * The price a new sale or invoice line starts at, per product: the saved selling price, or the recommended price
 * when the product doesn't have one yet.
 */
export async function loadStartingPrices(supabase: Client): Promise<Map<string, number | null>> {
  const { data } = await supabase.from("product_pricing_list").select("product_id, sell_price, recommended_price");
  return new Map((data ?? []).map((p) => [p.product_id!, p.sell_price ?? p.recommended_price ?? null]));
}

/** Active products with stock on hand and their starting price, for pickers. */
export async function loadStockPicks(supabase: Client): Promise<StockPick[]> {
  const [{ data: products }, { data: stock }, prices] = await Promise.all([
    supabase.from("product_list").select("id, sku, name").eq("status", "active").order("name"),
    supabase.from("product_stock").select("product_id, on_hand"),
    loadStartingPrices(supabase),
  ]);
  const stockBy = new Map((stock ?? []).map((s) => [s.product_id, s]));
  return (products ?? []).map((p) => {
    const onHand = stockBy.get(p.id!)?.on_hand ?? 0;
    const price = prices.get(p.id!) ?? null;
    return { id: p.id!, name: p.name!, sku: p.sku!, onHand, price, label: `${p.name} · ${p.sku} · ${onHand} in stock` };
  });
}
