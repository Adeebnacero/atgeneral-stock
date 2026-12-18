"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { Database } from "@atg/db";
import { createClient } from "@/lib/supabase/server";
import { dbMessage, isUuid, num, text, type FormState } from "@/lib/forms";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

function refresh(id?: string) {
  revalidatePath("/shipments");
  revalidatePath("/products");
  revalidatePath("/cost");
  if (id) revalidatePath(`/shipments/${id}`);
}

export async function createShipment(_prev: FormState, form: FormData): Promise<FormState> {
  const supplierId = text(form, "supplier_id");
  const invoiceDate = text(form, "invoice_date");
  const fieldErrors: Record<string, string> = {};
  if (!isUuid(supplierId)) fieldErrors.supplier_id = "Pick the stock partner.";
  if (invoiceDate && !DATE.test(invoiceDate)) fieldErrors.invoice_date = "Pick a date.";
  if (Object.keys(fieldErrors).length) return { fieldErrors };

  const supabase = await createClient();
  const { data, error } = await supabase.from("shipments").insert({
    supplier_id: supplierId!, invoice_no: text(form, "invoice_no"), invoice_date: invoiceDate, notes: text(form, "notes"),
  }).select("id").single();
  if (error) return { error: dbMessage(error) };
  refresh();
  redirect(`/shipments/${data.id}`);
}

/** Invoice details, what was paid in Rand, and the customs bill. Blank customs fields mean "not in yet". */
export async function updateShipment(_prev: FormState, form: FormData): Promise<FormState> {
  const id = text(form, "id");
  if (!isUuid(id)) return { error: "Unknown shipment." };
  const invoiceDate = text(form, "invoice_date");
  const randPaid = num(form, "rand_paid");
  const duty = num(form, "duty_billed");
  const vat = num(form, "import_vat_billed");
  const other = num(form, "other_charges");

  const fieldErrors: Record<string, string> = {};
  if (invoiceDate && !DATE.test(invoiceDate)) fieldErrors.invoice_date = "Pick a date.";
  if (Number.isNaN(randPaid) || (randPaid !== null && randPaid <= 0)) fieldErrors.rand_paid = "Enter the Rand amount, more than 0.";
  if (Number.isNaN(duty) || (duty !== null && duty < 0)) fieldErrors.duty_billed = "Enter an amount, or 0 if none was charged.";
  if (Number.isNaN(vat) || (vat !== null && vat < 0)) fieldErrors.import_vat_billed = "Enter an amount, or 0 if none was charged.";
  if (Number.isNaN(other) || (other !== null && other < 0)) fieldErrors.other_charges = "Enter an amount, or leave it blank.";
  if (Object.keys(fieldErrors).length) return { fieldErrors };

  const row: Database["public"]["Tables"]["shipments"]["Update"] = {
    invoice_no: text(form, "invoice_no"), invoice_date: invoiceDate, notes: text(form, "notes"),
  };
  if (form.has("rand_paid")) row.rand_paid = randPaid;
  if (form.has("duty_billed")) {
    row.duty_billed = duty;
    row.import_vat_billed = vat;
    row.other_charges = other ?? 0;
    row.customs_entry_no = text(form, "customs_entry_no");
  }

  const supabase = await createClient();
  const { error } = await supabase.from("shipments").update(row).eq("id", id);
  if (error) return { error: dbMessage(error) };
  refresh(id);
  return { saved: true };
}

export async function addLine(_prev: FormState, form: FormData): Promise<FormState> {
  const shipmentId = text(form, "shipment_id");
  const productId = text(form, "product_id");
  const qty = num(form, "qty");
  const price = num(form, "unit_price");
  let duty = num(form, "duty_pct");
  if (!isUuid(shipmentId)) return { error: "Unknown shipment." };

  const fieldErrors: Record<string, string> = {};
  if (!isUuid(productId)) fieldErrors.product_id = "Pick a product.";
  if (qty === null || Number.isNaN(qty) || qty <= 0 || !Number.isInteger(qty)) fieldErrors.qty = "Whole number, 1 or more.";
  if (price === null || Number.isNaN(price) || price < 0) fieldErrors.unit_price = "Enter the unit price.";
  if (Number.isNaN(duty) || (duty !== null && (duty < 0 || duty > 100))) fieldErrors.duty_pct = "0 to 100%.";
  if (Object.keys(fieldErrors).length) return { fieldErrors };

  const supabase = await createClient();
  if (duty === null) {
    const { data } = await supabase.from("product_list").select("effective_duty_pct").eq("id", productId!).maybeSingle();
    duty = data?.effective_duty_pct ?? 0;
  }
  const { error } = await supabase.from("shipment_lines").insert({
    shipment_id: shipmentId!, product_id: productId!, qty: qty!, unit_price: price!, duty_pct: duty,
  });
  if (error) return { error: dbMessage(error) };
  refresh(shipmentId!);
  return { saved: true };
}

export async function removeLine(lineId: string): Promise<{ error?: string }> {
  if (!isUuid(lineId)) return { error: "Unknown item." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("shipment_lines").delete().eq("id", lineId).select("shipment_id").maybeSingle();
  if (error) return { error: dbMessage(error) };
  if (data) refresh(data.shipment_id);
  return {};
}

export async function receiveShipment(_prev: FormState, form: FormData): Promise<FormState> {
  const id = text(form, "id");
  const on = text(form, "received_on");
  if (!isUuid(id)) return { error: "Unknown shipment." };
  if (!on || !DATE.test(on)) return { fieldErrors: { received_on: "Pick the date the stock arrived." } };
  const supabase = await createClient();
  const { error } = await supabase.rpc("receive_shipment", { p_shipment_id: id, p_received_on: on });
  if (error) return { error: dbMessage(error) };
  refresh(id);
  return { saved: true };
}

export async function reverseShipment(id: string): Promise<{ error?: string }> {
  if (!isUuid(id)) return { error: "Unknown shipment." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("reverse_shipment", { p_shipment_id: id });
  if (error) return { error: dbMessage(error) };
  refresh(id);
  return {};
}

export async function deleteShipment(id: string): Promise<{ error?: string }> {
  if (!isUuid(id)) return { error: "Unknown shipment." };
  const supabase = await createClient();
  const { error, count } = await supabase.from("shipments").delete({ count: "exact" }).eq("id", id);
  if (error) return { error: dbMessage(error) };
  if (!count) return { error: "That shipment was already removed." };
  refresh();
  redirect("/shipments");
}
