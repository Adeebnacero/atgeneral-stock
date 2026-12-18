"use client";

import { useEffect, useState } from "react";
import { Field, FormMessage, buttonClass, inputClass } from "@/components/ui";
import { useFormAction } from "@/lib/useFormAction";
import { addLine } from "../actions";

export type ProductOption = { id: string; label: string; duty: number | null; lastPrice: number | null };

export function AddLineForm({ shipmentId, currency, products }: { shipmentId: string; currency: string; products: ProductOption[] }) {
  const { state, pending, formRef, onSubmit } = useFormAction(addLine);
  const [productId, setProductId] = useState("");
  const product = products.find((p) => p.id === productId);
  const fe = state.fieldErrors ?? {};

  useEffect(() => {
    if (state.saved) {
      formRef.current?.reset();
      // eslint-disable-next-line react-hooks/set-state-in-effect -- clearing the picked product after a save
      setProductId("");
    }
  }, [state, formRef]);

  return (
    <form ref={formRef} onSubmit={onSubmit} className="flex flex-col gap-3 border-t border-line pt-4">
      <input type="hidden" name="shipment_id" value={shipmentId} />
      <div className="grid items-start gap-3 sm:grid-cols-[minmax(0,2fr)_90px_minmax(0,1fr)_90px_auto]">
        <Field label="Product" htmlFor="product_id" error={fe.product_id}>
          <select id="product_id" name="product_id" required value={productId} onChange={(e) => setProductId(e.target.value)} className={inputClass}>
            <option value="" disabled>Choose…</option>
            {products.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
        </Field>
        <Field label="Qty" htmlFor="qty" error={fe.qty}>
          <input id="qty" name="qty" inputMode="numeric" required className={inputClass} />
        </Field>
        <Field label={`Unit price (${currency})`} htmlFor="unit_price" error={fe.unit_price}
          hint={product?.lastPrice != null ? `Last time: ${product.lastPrice}` : undefined}>
          <input id="unit_price" name="unit_price" inputMode="decimal" required key={productId} defaultValue={product?.lastPrice ?? ""} className={inputClass} />
        </Field>
        <Field label="Duty %" htmlFor="duty_pct" error={fe.duty_pct}>
          <input id="duty_pct" name="duty_pct" inputMode="decimal" key={`d-${productId}`} placeholder={product?.duty != null ? String(product.duty) : "0"} className={inputClass} />
        </Field>
        <div className="sm:pt-[26px]">
          <button type="submit" disabled={pending} className={buttonClass.secondary + " w-full"}>{pending ? "Adding…" : "Add"}</button>
        </div>
      </div>
      <FormMessage error={state.error} />
    </form>
  );
}
