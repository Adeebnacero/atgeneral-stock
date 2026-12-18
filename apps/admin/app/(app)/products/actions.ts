"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { dbMessage, isUuid, num, text, type FormState } from "@/lib/forms";
import { PRODUCT_IMAGES_BUCKET } from "@/lib/images";

function refresh(id?: string) {
  revalidatePath("/products");
  if (id) revalidatePath(`/products/${id}`);
}

export async function saveProduct(_prev: FormState, form: FormData): Promise<FormState> {
  const id = text(form, "id");
  const name = text(form, "name");
  const categoryId = text(form, "category_id");
  const markup = num(form, "markup_pct");
  const duty = num(form, "duty_pct");
  const reorder = num(form, "reorder_level");
  const hs = text(form, "hs_code");

  const fieldErrors: Record<string, string> = {};
  if (!name) fieldErrors.name = "Give the product a name.";
  if (!categoryId || !isUuid(categoryId)) fieldErrors.category_id = "Pick a category.";
  if (Number.isNaN(markup) || (markup !== null && (markup < 0 || markup > 1000))) fieldErrors.markup_pct = "Enter a markup between 0 and 1000%, or leave it blank.";
  if (Number.isNaN(duty) || (duty !== null && (duty < 0 || duty > 100))) fieldErrors.duty_pct = "Enter a duty rate between 0 and 100%, or leave it blank.";
  if (Number.isNaN(reorder) || (reorder !== null && (reorder < 0 || !Number.isInteger(reorder)))) fieldErrors.reorder_level = "Enter a whole number, 0 or more.";
  if (hs && !/^[0-9. ]{2,20}$/.test(hs)) fieldErrors.hs_code = "Tariff codes are digits, like 8504.40.";
  if (Object.keys(fieldErrors).length) return { fieldErrors };

  const row = {
    name: name!, category_id: categoryId!, brand: text(form, "brand"), barcode: text(form, "barcode"),
    description: text(form, "description"), hs_code: hs, markup_pct: markup, duty_pct: duty,
    reorder_level: reorder ?? 0,
  };
  const messages = { duplicate: "Another product already has that barcode." };

  const supabase = await createClient();
  if (id) {
    const { error } = await supabase.from("products").update(row).eq("id", id);
    if (error) return { error: dbMessage(error, messages) };
    refresh(id);
    return { saved: true };
  }
  // The database makes the SKU and the website slug.
  const { data, error } = await supabase.from("products").insert({ ...row, slug: "" }).select("id").single();
  if (error) return { error: dbMessage(error, messages) };
  refresh();
  redirect(`/products/${data.id}?created=1`);
}

export async function setProductStatus(id: string, status: "active" | "archived"): Promise<{ error?: string }> {
  if (!isUuid(id)) return { error: "Unknown product." };
  const supabase = await createClient();
  const { error } = await supabase.from("products").update({ status }).eq("id", id);
  if (error) return { error: dbMessage(error) };
  refresh(id);
  return {};
}

export async function deleteProduct(id: string): Promise<{ error?: string }> {
  if (!isUuid(id)) return { error: "Unknown product." };
  const supabase = await createClient();
  const { data: images } = await supabase.from("product_images").select("storage_path").eq("product_id", id);
  const { error, count } = await supabase.from("products").delete({ count: "exact" }).eq("id", id);
  if (error) return { error: dbMessage(error, { inUse: "This product has stock history, so archive it instead." }) };
  if (!count) return { error: "That product was already removed, or your account can't remove it." };
  if (images?.length) await supabase.storage.from(PRODUCT_IMAGES_BUCKET).remove(images.map((i) => i.storage_path));
  refresh();
  redirect("/products");
}

// ---------------------------------------------------------------------------
// Photos. The browser uploads the file to storage; these record, reorder and remove them.
// ---------------------------------------------------------------------------

export async function addProductImage(productId: string, path: string): Promise<{ error?: string }> {
  if (!isUuid(productId) || !path.startsWith(`${productId}/`)) return { error: "That photo doesn't belong to this product." };
  const supabase = await createClient();
  const { data: last } = await supabase.from("product_images").select("sort_order").eq("product_id", productId)
    .order("sort_order", { ascending: false }).limit(1).maybeSingle();
  const { error } = await supabase.from("product_images").insert({ product_id: productId, storage_path: path, sort_order: (last?.sort_order ?? -1) + 1 });
  if (error) {
    await supabase.storage.from(PRODUCT_IMAGES_BUCKET).remove([path]);
    return { error: dbMessage(error) };
  }
  refresh(productId);
  return {};
}

export async function deleteProductImage(imageId: string): Promise<{ error?: string }> {
  if (!isUuid(imageId)) return { error: "Unknown photo." };
  const supabase = await createClient();
  const { data: img, error } = await supabase.from("product_images").delete().eq("id", imageId).select("product_id, storage_path").maybeSingle();
  if (error) return { error: dbMessage(error) };
  if (!img) return { error: "That photo was already removed." };
  await supabase.storage.from(PRODUCT_IMAGES_BUCKET).remove([img.storage_path]);
  refresh(img.product_id);
  return {};
}

export async function makeMainImage(imageId: string): Promise<{ error?: string }> {
  if (!isUuid(imageId)) return { error: "Unknown photo." };
  const supabase = await createClient();
  const { data: img } = await supabase.from("product_images").select("product_id").eq("id", imageId).maybeSingle();
  if (!img) return { error: "Unknown photo." };
  const { data: first } = await supabase.from("product_images").select("sort_order").eq("product_id", img.product_id)
    .order("sort_order").limit(1).maybeSingle();
  const { error } = await supabase.from("product_images").update({ sort_order: (first?.sort_order ?? 0) - 1 }).eq("id", imageId);
  if (error) return { error: dbMessage(error) };
  refresh(img.product_id);
  return {};
}

// ---------------------------------------------------------------------------
// Which stock partners supply this product
// ---------------------------------------------------------------------------

export async function linkPartner(_prev: FormState, form: FormData): Promise<FormState> {
  const productId = text(form, "product_id");
  const supplierId = text(form, "supplier_id");
  const price = num(form, "last_unit_price");
  if (!isUuid(productId)) return { error: "Unknown product." };
  if (!isUuid(supplierId)) return { fieldErrors: { supplier_id: "Pick a stock partner." } };
  if (Number.isNaN(price) || (price !== null && price < 0)) return { fieldErrors: { last_unit_price: "Enter a price, or leave it blank." } };

  const supabase = await createClient();
  const [{ data: partner }, { count }] = await Promise.all([
    supabase.from("suppliers").select("currency").eq("id", supplierId).maybeSingle(),
    supabase.from("supplier_products").select("id", { count: "exact", head: true }).eq("product_id", productId),
  ]);
  if (!partner) return { fieldErrors: { supplier_id: "Pick a stock partner." } };

  const { error } = await supabase.from("supplier_products").insert({
    product_id: productId, supplier_id: supplierId, supplier_sku: text(form, "supplier_sku"),
    last_unit_price: price, currency: partner.currency, preferred: !count,
  });
  if (error) return { error: dbMessage(error, { duplicate: "That partner is already linked to this product." }) };
  refresh(productId);
  revalidatePath(`/partners/${supplierId}`);
  return { saved: true };
}

export async function unlinkPartner(linkId: string): Promise<{ error?: string }> {
  if (!isUuid(linkId)) return { error: "Unknown link." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("supplier_products").delete().eq("id", linkId).select("product_id, supplier_id, preferred").maybeSingle();
  if (error) return { error: dbMessage(error) };
  if (!data) return { error: "Already removed." };
  if (data.preferred) {
    // Keep one preferred partner if any are left.
    const { data: next } = await supabase.from("supplier_products").select("id").eq("product_id", data.product_id).order("created_at").limit(1).maybeSingle();
    if (next) await supabase.from("supplier_products").update({ preferred: true }).eq("id", next.id);
  }
  refresh(data.product_id);
  revalidatePath(`/partners/${data.supplier_id}`);
  return {};
}

export async function setPreferredPartner(linkId: string): Promise<{ error?: string }> {
  if (!isUuid(linkId)) return { error: "Unknown link." };
  const supabase = await createClient();
  const { data: link } = await supabase.from("supplier_products").select("product_id").eq("id", linkId).maybeSingle();
  if (!link) return { error: "Unknown link." };
  const { error: clearError } = await supabase.from("supplier_products").update({ preferred: false }).eq("product_id", link.product_id).eq("preferred", true);
  if (clearError) return { error: dbMessage(clearError) };
  const { error } = await supabase.from("supplier_products").update({ preferred: true }).eq("id", linkId);
  if (error) return { error: dbMessage(error) };
  refresh(link.product_id);
  return {};
}
