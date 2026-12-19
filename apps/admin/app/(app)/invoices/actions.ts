"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { dbMessage, isUuid } from "@/lib/forms";
import { addDays, todayInSA } from "@/lib/documents";

function refresh(id?: string) {
  revalidatePath("/invoices");
  revalidatePath("/customers");
  if (id) revalidatePath(`/invoices/${id}`);
}

/** Starts a draft quote or invoice, optionally for a saved customer. */
export async function createDocument(kind: "quote" | "invoice", customerId?: string): Promise<{ error?: string }> {
  const supabase = await createClient();
  const { data: biz } = await supabase.from("business_profile").select("payment_terms_days, quote_valid_days").maybeSingle();
  const today = todayInSA();
  const days = kind === "quote" ? (biz?.quote_valid_days ?? 30) : (biz?.payment_terms_days ?? 7);
  let billTo = {};
  if (customerId && isUuid(customerId)) {
    const { data: c } = await supabase.from("customers").select("*").eq("id", customerId).maybeSingle();
    if (c) billTo = { customer_id: c.id, bill_to_name: c.name, bill_to_email: c.email, bill_to_phone: c.phone, bill_to_address: c.address, bill_to_vat_no: c.vat_no };
  }
  const { data, error } = await supabase.from("documents")
    .insert({ kind, issue_date: today, due_date: addDays(today, days), ...billTo })
    .select("id").single();
  if (error) return { error: dbMessage(error) };
  refresh();
  redirect(`/invoices/${data.id}`);
}

const money = z.coerce.number().min(0).max(100_000_000);
const draftSchema = z.object({
  id: z.uuid(),
  customer_id: z.uuid().nullable(),
  bill_to_name: z.string().trim().max(160),
  bill_to_email: z.union([z.literal(""), z.email("That email address doesn't look right.")]),
  bill_to_phone: z.string().trim().max(40),
  bill_to_address: z.string().trim().max(400),
  bill_to_vat_no: z.string().trim().max(40),
  issue_date: z.iso.date(),
  due_date: z.union([z.literal(""), z.iso.date()]),
  reference: z.string().trim().max(80),
  notes: z.string().trim().max(2000),
  discount: money,
  delivery: money,
  lines: z.array(z.object({
    product_id: z.uuid().nullable(),
    description: z.string().trim().min(1, "Every line needs a description.").max(500),
    qty: z.coerce.number().positive("Quantities must be more than 0.").max(1_000_000),
    unit_price: money,
  })).max(200),
});
export type DraftInput = z.input<typeof draftSchema>;

/** Saves a draft: its details and all its lines. */
export async function saveDraft(input: DraftInput): Promise<{ error?: string }> {
  const parsed = draftSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form." };
  const d = parsed.data;
  const blank = (s: string) => (s === "" ? null : s);
  const supabase = await createClient();
  const { error } = await supabase.from("documents").update({
    customer_id: d.customer_id, bill_to_name: blank(d.bill_to_name), bill_to_email: blank(d.bill_to_email),
    bill_to_phone: blank(d.bill_to_phone), bill_to_address: blank(d.bill_to_address), bill_to_vat_no: blank(d.bill_to_vat_no),
    issue_date: d.issue_date, due_date: blank(d.due_date), reference: blank(d.reference), notes: blank(d.notes),
    discount: d.discount, delivery: d.delivery,
  }).eq("id", d.id);
  if (error) return { error: dbMessage(error) };
  const { error: delError } = await supabase.from("document_lines").delete().eq("document_id", d.id);
  if (delError) return { error: dbMessage(delError) };
  if (d.lines.length) {
    const { error: insError } = await supabase.from("document_lines").insert(
      d.lines.map((l, i) => ({ document_id: d.id, sort_order: i, product_id: l.product_id, description: l.description, qty: l.qty, unit_price: l.unit_price })),
    );
    if (insError) return { error: dbMessage(insError) };
  }
  refresh(d.id);
  return {};
}

/** Saves and issues a draft, which gives it its number and locks it. */
export async function issueDocument(input: DraftInput): Promise<{ error?: string }> {
  const saved = await saveDraft(input);
  if (saved.error) return saved;
  const supabase = await createClient();
  const { error } = await supabase.from("documents").update({ status: "issued" }).eq("id", input.id as string);
  if (error) return { error: dbMessage(error) };
  refresh(input.id as string);
  return {};
}

export async function deleteDraft(id: string): Promise<{ error?: string }> {
  if (!isUuid(id)) return { error: "Unknown document." };
  const supabase = await createClient();
  const { data: doc } = await supabase.from("documents").select("kind").eq("id", id).maybeSingle();
  const { error } = await supabase.from("documents").delete().eq("id", id);
  if (error) return { error: dbMessage(error) };
  refresh();
  redirect(`/invoices?kind=${doc?.kind ?? "invoice"}`);
}

const STATUS_CHANGES = ["cancelled", "declined", "issued"] as const;
export async function setStatus(id: string, status: (typeof STATUS_CHANGES)[number]): Promise<{ error?: string }> {
  if (!isUuid(id) || !STATUS_CHANGES.includes(status)) return { error: "Unknown change." };
  const supabase = await createClient();
  const { error } = await supabase.from("documents").update({ status }).eq("id", id);
  if (error) return { error: dbMessage(error) };
  refresh(id);
  return {};
}

const paidSchema = z.object({
  id: z.uuid(),
  paid_on: z.iso.date("Pick the date it was paid."),
  payment_method: z.enum(["eft", "cash", "card", "other"]),
  payment_reference: z.string().trim().max(80),
});
export async function markPaid(input: z.input<typeof paidSchema>): Promise<{ error?: string }> {
  const parsed = paidSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the payment details." };
  const p = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.from("documents").update({
    status: "paid", paid_on: p.paid_on, payment_method: p.payment_method, payment_reference: p.payment_reference || null,
  }).eq("id", p.id);
  if (error) return { error: dbMessage(error) };
  refresh(p.id);
  return {};
}

export async function convertToInvoice(quoteId: string): Promise<{ error?: string }> {
  if (!isUuid(quoteId)) return { error: "Unknown quote." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("convert_quote_to_invoice", { p_quote_id: quoteId });
  if (error) return { error: dbMessage(error) };
  refresh(quoteId);
  redirect(`/invoices/${data}`);
}

/** A new draft copied from any quote or invoice: same customer and lines, today's dates. */
export async function duplicateDocument(id: string): Promise<{ error?: string }> {
  if (!isUuid(id)) return { error: "Unknown document." };
  const supabase = await createClient();
  const [{ data: src }, { data: lines }, { data: biz }] = await Promise.all([
    supabase.from("documents").select("*").eq("id", id).maybeSingle(),
    supabase.from("document_lines").select("*").eq("document_id", id).order("sort_order"),
    supabase.from("business_profile").select("payment_terms_days, quote_valid_days").maybeSingle(),
  ]);
  if (!src) return { error: "Unknown document." };
  const today = todayInSA();
  const days = src.kind === "quote" ? (biz?.quote_valid_days ?? 30) : (biz?.payment_terms_days ?? 7);
  const { data: copy, error } = await supabase.from("documents").insert({
    kind: src.kind, customer_id: src.customer_id, bill_to_name: src.bill_to_name, bill_to_email: src.bill_to_email,
    bill_to_phone: src.bill_to_phone, bill_to_address: src.bill_to_address, bill_to_vat_no: src.bill_to_vat_no,
    issue_date: today, due_date: addDays(today, days), reference: src.reference, notes: src.notes,
    discount: src.discount, delivery: src.delivery,
  }).select("id").single();
  if (error) return { error: dbMessage(error) };
  if (lines?.length) {
    await supabase.from("document_lines").insert(lines.map((l) => ({
      document_id: copy.id, sort_order: l.sort_order, product_id: l.product_id, description: l.description, qty: l.qty, unit_price: l.unit_price,
    })));
  }
  refresh();
  redirect(`/invoices/${copy.id}`);
}
