import type { createClient } from "@/lib/supabase/server";
import type { CategoryChoice } from "./ProductForm";

export async function loadCategoryChoices(supabase: Awaited<ReturnType<typeof createClient>>): Promise<CategoryChoice[]> {
  const { data } = await supabase.from("category_tree").select("id, path, effective_markup_pct, effective_duty_pct").order("sort_key");
  return (data ?? []).map((c) => ({ id: c.id!, path: c.path!, markup: c.effective_markup_pct, duty: c.effective_duty_pct }));
}
