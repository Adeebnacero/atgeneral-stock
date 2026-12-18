"use client";

import Link from "next/link";
import { useState } from "react";
import type { Tables } from "@atg/db";
import { Field, FormMessage, Panel, buttonClass, inputClass, pct } from "@/components/ui";
import { useFormAction } from "@/lib/useFormAction";
import { saveProduct } from "./actions";

export type CategoryChoice = { id: string; path: string; markup: number | null; duty: number | null };

export function ProductForm({ product, categories }: { product?: Tables<"products">; categories: CategoryChoice[] }) {
  const { state, pending, formRef, onSubmit } = useFormAction(saveProduct);
  const [categoryId, setCategoryId] = useState(product?.category_id ?? "");
  const category = categories.find((c) => c.id === categoryId);
  const fe = state.fieldErrors ?? {};

  if (!categories.length) {
    return (
      <Panel title="Add a category first">
        <p className="text-sm text-muted">Every product sits in a category, which sets its markup and customs duty.</p>
        <Link href="/categories" className={buttonClass.primary + " self-start"}>Set up categories</Link>
      </Panel>
    );
  }

  return (
    <form ref={formRef} onSubmit={onSubmit} className="flex flex-col gap-5">
      {product ? <input type="hidden" name="id" value={product.id} /> : null}
      <Panel title="Details">
        <div className="grid gap-4 sm:grid-cols-[1fr_200px]">
          <Field label="Product name" htmlFor="name" error={fe.name}>
            <input id="name" name="name" required maxLength={160} defaultValue={product?.name ?? ""} className={inputClass} autoFocus={!product} />
          </Field>
          <Field label="SKU" htmlFor="sku" hint={product ? "Made by the system" : "Made when you save"}>
            <input id="sku" value={product?.sku ?? "ATG-·····"} disabled className={inputClass + " font-mono"} />
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Category" htmlFor="category_id" error={fe.category_id}>
            <select id="category_id" name="category_id" required value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className={inputClass}>
              <option value="" disabled>Choose a category</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.path}</option>)}
            </select>
          </Field>
          <Field label="Brand" htmlFor="brand">
            <input id="brand" name="brand" maxLength={80} defaultValue={product?.brand ?? ""} className={inputClass} />
          </Field>
          <Field label="Barcode" htmlFor="barcode" error={fe.barcode} hint="The number under the barcode on the box, if it has one">
            <input id="barcode" name="barcode" inputMode="numeric" maxLength={64} defaultValue={product?.barcode ?? ""} className={inputClass + " font-mono"} />
          </Field>
          <Field label="Reorder level" htmlFor="reorder_level" error={fe.reorder_level} hint="Flag the product as low when stock drops to this">
            <input id="reorder_level" name="reorder_level" inputMode="numeric" defaultValue={product?.reorder_level ?? 0} className={inputClass} />
          </Field>
        </div>
        <Field label="Description" htmlFor="description" hint="Optional. Will be used on the website later.">
          <textarea id="description" name="description" rows={4} maxLength={5000} defaultValue={product?.description ?? ""} className={inputClass + " h-auto py-2.5"} />
        </Field>
      </Panel>

      <Panel title="Pricing and customs" intro="Leave these blank to use the category's rates.">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Markup %" htmlFor="markup_pct" error={fe.markup_pct} hint={category ? `Category: ${pct(category.markup)}` : undefined}>
            <input id="markup_pct" name="markup_pct" inputMode="decimal" defaultValue={product?.markup_pct ?? ""} placeholder={category?.markup != null ? String(category.markup) : ""} className={inputClass} />
          </Field>
          <Field label="Customs duty %" htmlFor="duty_pct" error={fe.duty_pct} hint={category ? `Category: ${pct(category.duty)}` : undefined}>
            <input id="duty_pct" name="duty_pct" inputMode="decimal" defaultValue={product?.duty_pct ?? ""} placeholder={category?.duty != null ? String(category.duty) : ""} className={inputClass} />
          </Field>
          <Field label="Tariff (HS) code" htmlFor="hs_code" error={fe.hs_code} hint="From the customs bill, e.g. 8504.40">
            <input id="hs_code" name="hs_code" maxLength={20} defaultValue={product?.hs_code ?? ""} className={inputClass + " font-mono"} />
          </Field>
        </div>
      </Panel>

      <FormMessage error={state.error ?? (Object.keys(fe).length ? "Check the highlighted fields." : undefined)} saved={state.saved} />
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={pending} className={buttonClass.primary}>
          {pending ? "Saving…" : product ? "Save changes" : "Add product"}
        </button>
        <Link href="/products" className={buttonClass.secondary}>{product ? "Back to list" : "Cancel"}</Link>
      </div>
    </form>
  );
}
