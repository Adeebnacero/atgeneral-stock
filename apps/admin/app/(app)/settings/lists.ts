"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { dbMessage, isUuid } from "@/lib/forms";

type ListTable = "sales_channels" | "adjustment_reasons";
const PATHS = ["/settings", "/sales", "/sales/new", "/stock/adjust"];
const refresh = () => PATHS.forEach((p) => revalidatePath(p));
const dup = { duplicate: "There's already one with that name." };

function cleanName(name: string): string | null {
  const n = name.trim().replace(/\s+/g, " ");
  return n.length >= 1 && n.length <= 60 ? n : null;
}

export async function addListItem(table: ListTable, name: string, direction?: "in" | "out"): Promise<{ error?: string }> {
  const n = cleanName(name);
  if (!n) return { error: "Enter a name (up to 60 characters)." };
  const supabase = await createClient();
  const { count } = await supabase.from(table).select("id", { count: "exact", head: true });
  const sort_order = (count ?? 0) + 1;
  const { error } = table === "adjustment_reasons"
    ? await supabase.from("adjustment_reasons").insert({ name: n, direction: direction === "in" ? "in" : "out", sort_order })
    : await supabase.from("sales_channels").insert({ name: n, sort_order });
  if (error) return { error: dbMessage(error, dup) };
  refresh();
  return {};
}

export async function updateListItem(table: ListTable, id: string, patch: { name?: string; active?: boolean }): Promise<{ error?: string }> {
  if (!isUuid(id)) return { error: "Unknown item." };
  const row: { name?: string; active?: boolean } = {};
  if (patch.name !== undefined) {
    const n = cleanName(patch.name);
    if (!n) return { error: "Enter a name (up to 60 characters)." };
    row.name = n;
  }
  if (patch.active !== undefined) row.active = patch.active;
  const supabase = await createClient();
  const { error } = await supabase.from(table).update(row).eq("id", id);
  if (error) return { error: dbMessage(error, dup) };
  refresh();
  return {};
}

export async function deleteListItem(table: ListTable, id: string): Promise<{ error?: string }> {
  if (!isUuid(id)) return { error: "Unknown item." };
  const supabase = await createClient();
  const { error } = await supabase.from(table).delete().eq("id", id);
  if (error) return { error: dbMessage(error, { inUse: "It's already used on past records, so it can't be removed. Hide it instead." }) };
  refresh();
  return {};
}
