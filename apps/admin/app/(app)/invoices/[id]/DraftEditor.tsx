"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import type { Tables } from "@atg/db";
import { ConfirmButton } from "@/components/ConfirmButton";
import { Field, FormMessage, Panel, buttonClass, inputClass } from "@/components/ui";
import { rand } from "@/lib/money";
import { deleteDraft, issueDocument, saveDraft, type DraftInput } from "../actions";

export type ProductPick = { id: string; label: string; name: string; price: number | null; onHand: number };
type Line = { key: string; product_id: string | null; description: string; qty: string; unit_price: string };

const toNum = (s: string) => {
  const n = Number(String(s).replace(/^R\s*/i, "").replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(n) ? n : 0;
};
let keySeq = 0;
const newKey = () => `l${++keySeq}`;

export function DraftEditor({ doc, initialLines, customers, products }: {
  doc: Tables<"documents">;
  initialLines: Tables<"document_lines">[];
  customers: Tables<"customers">[];
  products: ProductPick[];
}) {
  const isQuote = doc.kind === "quote";
  const [f, setF] = useState({
    customer_id: doc.customer_id ?? "",
    bill_to_name: doc.bill_to_name ?? "", bill_to_email: doc.bill_to_email ?? "", bill_to_phone: doc.bill_to_phone ?? "",
    bill_to_address: doc.bill_to_address ?? "", bill_to_vat_no: doc.bill_to_vat_no ?? "",
    issue_date: doc.issue_date, due_date: doc.due_date ?? "", reference: doc.reference ?? "", notes: doc.notes ?? "",
    discount: doc.discount ? String(doc.discount) : "", delivery: doc.delivery ? String(doc.delivery) : "",
  });
  const [lines, setLines] = useState<Line[]>(() =>
    initialLines.map((l) => ({ key: newKey(), product_id: l.product_id, description: l.description, qty: String(l.qty), unit_price: String(l.unit_price) })),
  );
  const [message, setMessage] = useState<{ error?: string; saved?: string }>({});
  const [pending, start] = useTransition();
  const [pick, setPick] = useState("");

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setF((p) => ({ ...p, [k]: e.target.value }));
  const setLine = (key: string, k: keyof Line, v: string) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, [k]: v } : l)));

  function chooseCustomer(id: string) {
    const c = customers.find((x) => x.id === id);
    setF((p) => ({
      ...p, customer_id: id,
      ...(c ? { bill_to_name: c.name, bill_to_email: c.email ?? "", bill_to_phone: c.phone ?? "", bill_to_address: c.address ?? "", bill_to_vat_no: c.vat_no ?? "" } : {}),
    }));
  }
  function addProduct(id: string) {
    const p = products.find((x) => x.id === id);
    if (!p) return;
    setLines((ls) => [...ls, { key: newKey(), product_id: p.id, description: p.name, qty: "1", unit_price: p.price !== null ? p.price.toFixed(2) : "" }]);
    setPick("");
  }
  const addService = () => setLines((ls) => [...ls, { key: newKey(), product_id: null, description: "", qty: "1", unit_price: "" }]);
  const move = (i: number, d: -1 | 1) => setLines((ls) => {
    const j = i + d;
    if (j < 0 || j >= ls.length) return ls;
    const c = ls.slice();
    [c[i], c[j]] = [c[j]!, c[i]!];
    return c;
  });

  const totals = useMemo(() => {
    const sub = lines.reduce((a, l) => a + Math.round(toNum(l.qty) * toNum(l.unit_price) * 100) / 100, 0);
    return { sub, total: sub - toNum(f.discount) + toNum(f.delivery) };
  }, [lines, f.discount, f.delivery]);

  const payload = (): DraftInput => ({
    id: doc.id, customer_id: f.customer_id || null,
    bill_to_name: f.bill_to_name, bill_to_email: f.bill_to_email.trim(), bill_to_phone: f.bill_to_phone, bill_to_address: f.bill_to_address,
    bill_to_vat_no: f.bill_to_vat_no, issue_date: f.issue_date, due_date: f.due_date, reference: f.reference, notes: f.notes,
    discount: toNum(f.discount), delivery: toNum(f.delivery),
    lines: lines.filter((l) => l.description.trim() || toNum(l.unit_price)).map((l) => ({
      product_id: l.product_id, description: l.description, qty: toNum(l.qty), unit_price: toNum(l.unit_price),
    })),
  });

  function save() {
    setMessage({});
    start(async () => {
      const r = await saveDraft(payload());
      setMessage(r.error ? { error: r.error } : { saved: "Draft saved." });
    });
  }
  function issue() {
    setMessage({});
    start(async () => {
      const r = await issueDocument(payload());
      if (r.error) setMessage({ error: r.error });
    });
  }

  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
      <div className="flex min-w-0 flex-col gap-5">
        <Panel title="Lines" intro="Add products from your stock list, or a service line you type yourself.">
          {lines.length ? (
            <div className="-mx-5 overflow-x-auto sm:-mx-6">
              <table className="w-full min-w-[640px] text-sm">
                <thead>
                  <tr className="border-b border-line text-left text-xs font-semibold tracking-wide text-faint uppercase">
                    <th className="px-5 py-2.5 sm:px-6">Description</th>
                    <th className="w-24 px-2 py-2.5">Qty</th>
                    <th className="w-32 px-2 py-2.5">Price each (R)</th>
                    <th className="w-28 px-2 py-2.5 text-right">Amount</th>
                    <th className="w-24 px-5 py-2.5 sm:px-6"><span className="sr-only">Move or remove</span></th>
                  </tr>
                </thead>
                <tbody>
                  {lines.map((l, i) => {
                    const p = l.product_id ? products.find((x) => x.id === l.product_id) : undefined;
                    return (
                      <tr key={l.key} className="border-b border-line align-top last:border-b-0">
                        <td className="px-5 py-2 sm:px-6">
                          <textarea value={l.description} onChange={(e) => setLine(l.key, "description", e.target.value)} rows={1} maxLength={500}
                            aria-label={`Line ${i + 1} description`} placeholder="What you're charging for" className={inputClass + " h-auto min-h-11 resize-y py-2.5"} />
                          <span className="mt-1 block text-xs text-faint">
                            {l.product_id ? `Product${p ? ` · ${p.onHand} in stock` : ""}` : "Service or other"}
                          </span>
                        </td>
                        <td className="px-2 py-2"><input value={l.qty} onChange={(e) => setLine(l.key, "qty", e.target.value)} inputMode="decimal" aria-label={`Line ${i + 1} quantity`} className={inputClass} /></td>
                        <td className="px-2 py-2"><input value={l.unit_price} onChange={(e) => setLine(l.key, "unit_price", e.target.value)} inputMode="decimal" aria-label={`Line ${i + 1} price`} className={inputClass} /></td>
                        <td className="px-2 py-2 pt-5 text-right font-semibold text-strong">{rand(Math.round(toNum(l.qty) * toNum(l.unit_price) * 100) / 100)}</td>
                        <td className="px-5 py-2 sm:px-6">
                          <span className="flex items-center justify-end gap-1 pt-1">
                            <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up" className="min-h-10 px-1.5 text-muted hover:text-strong disabled:opacity-30">↑</button>
                            <button type="button" onClick={() => move(i, 1)} disabled={i === lines.length - 1} aria-label="Move down" className="min-h-10 px-1.5 text-muted hover:text-strong disabled:opacity-30">↓</button>
                            <button type="button" onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))} aria-label="Remove line" className="min-h-10 px-1.5 text-neg hover:underline">✕</button>
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : <p className="text-sm text-faint">No lines yet.</p>}

          <div className="flex flex-wrap items-end gap-3 border-t border-line pt-4">
            <div className="min-w-[240px] flex-1">
              <label htmlFor="add-product" className="mb-1.5 block text-sm font-medium text-fg2">Add a product</label>
              <select id="add-product" value={pick} onChange={(e) => addProduct(e.target.value)} className={inputClass}>
                <option value="">Choose a product…</option>
                {products.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
              </select>
            </div>
            <button type="button" onClick={addService} className={buttonClass.secondary}>+ Service line</button>
          </div>
          <p className="text-xs text-faint">Product prices start at the suggested price: average cost plus the category markup, rounded up to R x9.99. Change them as you like.</p>
        </Panel>

        <Panel>
          <div className="grid gap-4 sm:grid-cols-[1fr_240px]">
            <Field label={isQuote ? "Notes on the quote" : "Notes on the invoice"} htmlFor="notes" hint="Printed on the document">
              <textarea id="notes" value={f.notes} onChange={set("notes")} rows={4} maxLength={2000} className={inputClass + " h-auto py-2.5"} />
            </Field>
            <div className="flex flex-col gap-3 text-sm">
              <div className="flex justify-between"><span className="text-muted">Subtotal</span><span className="font-semibold text-strong">{rand(totals.sub)}</span></div>
              <label className="flex items-center justify-between gap-3"><span className="text-muted">Discount (R)</span>
                <input value={f.discount} onChange={set("discount")} inputMode="decimal" placeholder="0" className={inputClass + " h-10 w-28 text-right"} /></label>
              <label className="flex items-center justify-between gap-3"><span className="text-muted">Delivery (R)</span>
                <input value={f.delivery} onChange={set("delivery")} inputMode="decimal" placeholder="0" className={inputClass + " h-10 w-28 text-right"} /></label>
              <div className="flex justify-between border-t border-line2 pt-3 text-base"><span className="font-semibold text-strong">Total</span><span className="font-display text-xl font-bold text-strong">{rand(totals.total)}</span></div>
            </div>
          </div>
        </Panel>
      </div>

      <div className="flex flex-col gap-5 xl:sticky xl:top-6">
        <Panel title={isQuote ? "Quote for" : "Bill to"}>
          <Field label="Saved customer" htmlFor="customer_id" hint={<Link href={`/customers/new`} className="text-acct hover:underline">Add a new customer</Link>}>
            <select id="customer_id" value={f.customer_id} onChange={(e) => chooseCustomer(e.target.value)} className={inputClass}>
              <option value="">One-off customer (type below)</option>
              {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          <Field label="Name" htmlFor="bill_to_name"><input id="bill_to_name" value={f.bill_to_name} onChange={set("bill_to_name")} maxLength={160} className={inputClass} /></Field>
          <Field label="Email" htmlFor="bill_to_email"><input id="bill_to_email" type="email" value={f.bill_to_email} onChange={set("bill_to_email")} className={inputClass} /></Field>
          <Field label="Phone" htmlFor="bill_to_phone"><input id="bill_to_phone" value={f.bill_to_phone} onChange={set("bill_to_phone")} className={inputClass} /></Field>
          <Field label="Address" htmlFor="bill_to_address"><textarea id="bill_to_address" value={f.bill_to_address} onChange={set("bill_to_address")} rows={2} className={inputClass + " h-auto py-2.5"} /></Field>
        </Panel>
        <Panel title="Dates">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Date" htmlFor="issue_date"><input id="issue_date" type="date" value={f.issue_date} onChange={set("issue_date")} className={inputClass} /></Field>
            <Field label={isQuote ? "Valid until" : "Due"} htmlFor="due_date"><input id="due_date" type="date" value={f.due_date} onChange={set("due_date")} className={inputClass} /></Field>
          </div>
          <Field label="Customer reference or order number" htmlFor="reference"><input id="reference" value={f.reference} onChange={set("reference")} maxLength={80} className={inputClass} /></Field>
        </Panel>
        <Panel>
          <FormMessage error={message.error} saved={message.saved} />
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={issue} disabled={pending} className={buttonClass.primary}>{pending ? "Working…" : isQuote ? "Issue quote" : "Issue invoice"}</button>
            <button type="button" onClick={save} disabled={pending} className={buttonClass.secondary}>Save draft</button>
          </div>
          <p className="text-xs text-faint">Issuing gives it a number ({isQuote ? "QUO" : "INV"}-0001 and so on) and locks it. Then you can download the PDF or email it.</p>
          <div className="border-t border-line pt-3"><ConfirmButton label="Delete draft" confirmLabel="Delete draft" action={() => deleteDraft(doc.id)} /></div>
        </Panel>
      </div>
    </div>
  );
}
