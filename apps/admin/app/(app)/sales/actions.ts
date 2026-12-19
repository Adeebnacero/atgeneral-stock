"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { dbMessage, isUuid } from "@/lib/forms";

function refresh(id?: string) {
  for (const p of ["/sales", "/stock", "/products", "/cost", "/invoices", "/"]) revalidatePath(p);
  if (id) revalidatePath(`/sales/${id}`);
}

const saleSchema = z.object({
  sold_on: z.iso.date("Pick a date."),
  channel_id: z.uuid().nullable(),
  customer_id: z.uuid().nullable(),
  note: z.string().trim().max(500),
  lines: z.array(z.object({
    product_id: z.uuid("Pick a product on every line."),
    qty: z.coerce.number().int("Quantities must be whole numbers.").positive("Quantities must be more than 0.").max(100_000),
    unit_price: z.coerce.number().min(0, "Prices can't be negative.").max(10_000_000),
  })).min(1, "Add at least one item.").max(100),
});
export type SaleInput = z.input<typeof saleSchema>;

/** Records a sale: stock goes down at its average cost. */
export async function recordSale(input: SaleInput): Promise<{ error?: string }> {
  const parsed = saleSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("record_sale", { p: parsed.data });
  if (error) return { error: dbMessage(error, { duplicate: error.message }) };
  refresh();
  redirect(`/sales/${data}?saved=1`);
}

/** Records an issued or paid invoice's product lines as a sale. Service lines are skipped. */
export async function recordSaleFromInvoice(documentId: string, channelId: string | null): Promise<{ error?: string }> {
  if (!isUuid(documentId)) return { error: "Unknown invoice." };
  const supabase = await createClient();
  const [{ data: doc }, { data: lines }] = await Promise.all([
    supabase.from("documents").select("id, issue_date, customer_id, number").eq("id", documentId).maybeSingle(),
    supabase.from("document_lines").select("product_id, qty, unit_price").eq("document_id", documentId).not("product_id", "is", null).order("sort_order"),
  ]);
  if (!doc) return { error: "Unknown invoice." };
  if (!lines?.length) return { error: "This invoice has no products from your stock list, so there's no stock to take off." };
  if (lines.some((l) => !Number.isInteger(Number(l.qty)))) return { error: "Stock quantities must be whole numbers. One of the product lines has a part quantity." };
  const { data, error } = await supabase.rpc("record_sale", {
    p: {
      sold_on: doc.issue_date, document_id: doc.id, customer_id: doc.customer_id, channel_id: isUuid(channelId) ? channelId : null,
      note: `From invoice ${doc.number}`,
      lines: lines.map((l) => ({ product_id: l.product_id, qty: Number(l.qty), unit_price: Number(l.unit_price) })),
    },
  });
  if (error) return { error: dbMessage(error, { duplicate: error.message }) };
  refresh();
  revalidatePath(`/invoices/${documentId}`);
  redirect(`/sales/${data}?saved=1`);
}

/** Puts the stock back exactly as it was and marks the sale reversed. */
export async function reverseSale(id: string): Promise<{ error?: string }> {
  if (!isUuid(id)) return { error: "Unknown sale." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("reverse_sale", { p_sale: id });
  if (error) return { error: dbMessage(error) };
  refresh(id);
  return {};
}
