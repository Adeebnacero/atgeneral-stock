"use client";

import { useMemo, useState, useTransition } from "react";
import { Field, FormMessage, Panel, buttonClass, inputClass } from "@/components/ui";
import { rand } from "@/lib/money";
import type { StockPick } from "@/lib/productPicks";
import { recordSale } from "../actions";

type Line = { key: string; product_id: string; qty: string; unit_price: string };
type Option = { id: string; name: string };

let seq = 0;
const newKey = () => `l${++seq}`;
const toNum = (v: string) => Number(v.replace(/^R\s*/i, "").replace(/\s/g, "").replace(",", "."));

export function SaleForm({ products, channels, customers, today }: {
  products: StockPick[]; channels: Option[]; customers: Option[]; today: string;
}) {
  const [soldOn, setSoldOn] = useState(today);
  const [channel, setChannel] = useState(channels[0]?.id ?? "");
  const [customer, setCustomer] = useState("");
  const [note, setNote] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [pick, setPick] = useState("");
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();

  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const inStock = products.filter((p) => p.onHand > 0);

  const add = (id: string) => {
    setPick("");
    const p = byId.get(id);
    if (!p) return;
    setLines((ls) => {
      const existing = ls.find((l) => l.product_id === id);
      if (existing) return ls.map((l) => (l === existing ? { ...l, qty: String((Number(l.qty) || 0) + 1) } : l));
      return [...ls, { key: newKey(), product_id: id, qty: "1", unit_price: p.price !== null ? p.price.toFixed(2) : "" }];
    });
  };
  const update = (key: string, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const remove = (key: string) => setLines((ls) => ls.filter((l) => l.key !== key));

  const total = lines.reduce((a, l) => a + (toNum(l.qty) || 0) * (toNum(l.unit_price) || 0), 0);

  const submit = () => {
    setError(undefined);
    for (const l of lines) {
      const p = byId.get(l.product_id);
      if (p && toNum(l.qty) > p.onHand) { setError(`Not enough stock of ${p.name}: ${p.onHand} on hand.`); return; }
      if (l.unit_price.trim() === "" || Number.isNaN(toNum(l.unit_price))) { setError("Enter a price on every line (0 is fine)."); return; }
    }
    start(async () => {
      const res = await recordSale({
        sold_on: soldOn, channel_id: channel || null, customer_id: customer || null, note,
        lines: lines.map((l) => ({ product_id: l.product_id, qty: toNum(l.qty), unit_price: toNum(l.unit_price) })),
      });
      if (res?.error) setError(res.error);
    });
  };

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
      <Panel title="Items sold" intro="Prices start at the suggested price (cost plus your category markup). Change them to what you actually charged.">
        <div>
          <label htmlFor="add-product" className="mb-1.5 block text-sm font-medium text-fg2">Add a product</label>
          <select id="add-product" value={pick} onChange={(e) => add(e.target.value)} className={inputClass}>
            <option value="">{inStock.length ? "Choose a product…" : "Nothing is in stock yet"}</option>
            {inStock.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
        </div>
        {lines.length ? (
          <ul className="flex flex-col divide-y divide-line">
            {lines.map((l) => {
              const p = byId.get(l.product_id);
              const over = p ? toNum(l.qty) > p.onHand : false;
              return (
                <li key={l.key} className="grid grid-cols-[1fr_auto] items-end gap-3 py-3 sm:grid-cols-[minmax(0,1fr)_90px_130px_110px_auto]">
                  <div className="col-span-2 sm:col-span-1">
                    <p className="font-semibold text-strong">{p?.name}</p>
                    <p className={"text-xs " + (over ? "text-neg" : "text-faint")}>{p?.sku} · {p?.onHand} in stock</p>
                  </div>
                  <Field label="Qty" htmlFor={`qty-${l.key}`}>
                    <input id={`qty-${l.key}`} inputMode="numeric" value={l.qty} onChange={(e) => update(l.key, { qty: e.target.value })} className={inputClass} />
                  </Field>
                  <Field label="Price each" htmlFor={`price-${l.key}`}>
                    <input id={`price-${l.key}`} inputMode="decimal" value={l.unit_price} onChange={(e) => update(l.key, { unit_price: e.target.value })} className={inputClass} />
                  </Field>
                  <p className="hidden h-11 content-center text-right font-semibold text-strong sm:block">{rand((toNum(l.qty) || 0) * (toNum(l.unit_price) || 0))}</p>
                  <button type="button" onClick={() => remove(l.key)} className="min-h-11 px-2 text-sm font-medium text-neg hover:underline">Remove</button>
                </li>
              );
            })}
          </ul>
        ) : <p className="text-sm text-faint">No items yet. Pick a product above. Picking it again adds one more.</p>}
        <div className="flex justify-end border-t border-line pt-3 font-display text-xl font-bold text-strong">Total {rand(total)}</div>
      </Panel>

      <Panel title="Details">
        <Field label="Date sold" htmlFor="sold_on"><input id="sold_on" type="date" value={soldOn} max={today} onChange={(e) => setSoldOn(e.target.value)} className={inputClass} /></Field>
        <Field label="Where" htmlFor="channel">
          <select id="channel" value={channel} onChange={(e) => setChannel(e.target.value)} className={inputClass}>
            <option value="">Not set</option>
            {channels.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
        <Field label="Customer (optional)" htmlFor="customer">
          <select id="customer" value={customer} onChange={(e) => setCustomer(e.target.value)} className={inputClass}>
            <option value="">Walk-in / not recorded</option>
            {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
        <Field label="Note (optional)" htmlFor="note"><input id="note" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} className={inputClass} /></Field>
        <FormMessage error={error} />
        <button type="button" disabled={pending || !lines.length} onClick={submit} className={buttonClass.primary}>{pending ? "Recording…" : "Record sale"}</button>
      </Panel>
    </div>
  );
}
