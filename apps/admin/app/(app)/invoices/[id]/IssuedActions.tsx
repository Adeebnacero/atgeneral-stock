"use client";

import { useState, useTransition } from "react";
import type { Tables } from "@atg/db";
import { ConfirmButton } from "@/components/ConfirmButton";
import { Field, FormMessage, Panel, buttonClass, inputClass } from "@/components/ui";
import { PAYMENT_METHODS } from "@/lib/documents";
import { convertToInvoice, duplicateDocument, markPaid, setStatus } from "../actions";
import { emailDocument } from "../send";
import { recordSaleFromInvoice } from "../../sales/actions";
import Link from "next/link";

export type InvoiceStock = { saleId: string | null; saleRef: string | null; productLines: number; channels: { id: string; name: string }[] };

export function IssuedActions({ doc, total, emailReady, bizName, today, stock }: {
  doc: Tables<"documents">; total: string; emailReady: boolean; bizName: string; today: string; stock?: InvoiceStock;
}) {
  const isQuote = doc.kind === "quote";
  const label = isQuote ? "quote" : "invoice";
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ error?: string; saved?: string }>({});
  const [to, setTo] = useState(doc.bill_to_email ?? "");
  const [cc, setCc] = useState("");
  const [subject, setSubject] = useState(`${isQuote ? "Quote" : "Invoice"} ${doc.number} from ${bizName}`);
  const [message, setMessage] = useState(
    `Hi ${doc.bill_to_name ?? ""},\n\nPlease find ${isQuote ? "our quote" : "your invoice"} ${doc.number} attached, for ${total}.` +
    (isQuote ? "\n\nLet us know if you'd like to go ahead." : "\n\nPlease use the invoice number as your payment reference.") +
    `\n\nThank you,\n${bizName}`,
  );
  const [saleChannel, setSaleChannel] = useState(stock?.channels[0]?.id ?? "");
  const [paid, setPaid] = useState({ paid_on: today, payment_method: "eft" as "eft" | "cash" | "card" | "other", payment_reference: "" });

  const run = (fn: () => Promise<{ error?: string }>, ok?: string) => {
    setMsg({});
    start(async () => {
      const r = await fn();
      setMsg(r?.error ? { error: r.error } : ok ? { saved: ok } : {});
    });
  };
  const open = doc.status === "issued";

  return (
    <div className="flex flex-col gap-5">
      <Panel title="Download">
        <div className="flex flex-wrap gap-2">
          <a href={`/invoices/${doc.id}/pdf?download=1`} className={buttonClass.primary}>Download PDF</a>
          <a href={`/invoices/${doc.id}/pdf`} target="_blank" rel="noopener" className={buttonClass.secondary}>Open in new tab</a>
        </div>
      </Panel>

      {doc.status !== "cancelled" ? (
        <Panel title={`Email the ${label}`} intro={doc.sent_at ? `Last emailed to ${doc.sent_to} on ${new Date(doc.sent_at).toLocaleString("en-ZA", { dateStyle: "medium", timeStyle: "short" })}.` : "The PDF is attached."}>
          {emailReady ? (
            <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); run(() => emailDocument({ id: doc.id, to, cc, subject, message }), `Emailed to ${to}.`); }}>
              <Field label="To" htmlFor="to"><input id="to" type="email" required value={to} onChange={(e) => setTo(e.target.value)} className={inputClass} /></Field>
              <Field label="Copy to (optional)" htmlFor="cc"><input id="cc" type="email" value={cc} onChange={(e) => setCc(e.target.value)} className={inputClass} /></Field>
              <Field label="Subject" htmlFor="subject"><input id="subject" value={subject} onChange={(e) => setSubject(e.target.value)} className={inputClass} /></Field>
              <Field label="Message" htmlFor="message"><textarea id="message" rows={7} value={message} onChange={(e) => setMessage(e.target.value)} className={inputClass + " h-auto py-2.5"} /></Field>
              <button type="submit" disabled={pending} className={buttonClass.primary + " self-start"}>{pending ? "Sending…" : doc.sent_at ? "Send again" : "Send email"}</button>
            </form>
          ) : (
            <div className="flex flex-col gap-2 text-sm text-muted">
              <p>Email isn&apos;t switched on yet. Until it is, download the PDF and send it yourself.</p>
              <p>To switch it on, add the four email settings in Vercel. The steps are in Settings, under Business details.</p>
            </div>
          )}
        </Panel>
      ) : null}

      {!isQuote && open ? (
        <Panel title="Mark as paid">
          <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); run(() => markPaid({ id: doc.id, ...paid }), "Marked as paid."); }}>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Paid on" htmlFor="paid_on"><input id="paid_on" type="date" value={paid.paid_on} max={today} onChange={(e) => setPaid({ ...paid, paid_on: e.target.value })} className={inputClass} /></Field>
              <Field label="How" htmlFor="payment_method">
                <select id="payment_method" value={paid.payment_method} onChange={(e) => setPaid({ ...paid, payment_method: e.target.value as typeof paid.payment_method })} className={inputClass}>
                  {PAYMENT_METHODS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
                </select>
              </Field>
            </div>
            <Field label="Payment reference (optional)" htmlFor="payment_reference"><input id="payment_reference" value={paid.payment_reference} onChange={(e) => setPaid({ ...paid, payment_reference: e.target.value })} className={inputClass} /></Field>
            <button type="submit" disabled={pending} className={buttonClass.primary + " self-start"}>Mark as paid</button>
          </form>
        </Panel>
      ) : null}

      {stock ? (
        <Panel title="Stock" intro={stock.saleId ? undefined : "Invoices don't take stock off by themselves. Record it as a sale when the goods have gone out."}>
          {stock.saleId ? (
            <p className="text-sm text-muted">Recorded as sale <Link href={`/sales/${stock.saleId}`} className="font-medium text-acct hover:underline">{stock.saleRef}</Link>. Stock has been taken off.</p>
          ) : stock.productLines === 0 ? (
            <p className="text-sm text-faint">This invoice has only service lines, so there&apos;s no stock to take off.</p>
          ) : (
            <div className="flex flex-wrap items-end gap-3">
              <Field label="Where" htmlFor="sale_channel">
                <select id="sale_channel" value={saleChannel} onChange={(e) => setSaleChannel(e.target.value)} className={inputClass + " w-auto"}>
                  <option value="">Not set</option>
                  {stock.channels.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </Field>
              <button type="button" disabled={pending} onClick={() => run(() => recordSaleFromInvoice(doc.id, saleChannel || null))} className={buttonClass.primary}>
                Record as sale ({stock.productLines} product line{stock.productLines === 1 ? "" : "s"})
              </button>
            </div>
          )}
        </Panel>
      ) : null}

      <Panel title="More">
        <FormMessage error={msg.error} saved={msg.saved} />
        <div className="flex flex-wrap items-center gap-2">
          {isQuote && ["issued", "accepted"].includes(doc.status) ? (
            <button type="button" disabled={pending} onClick={() => run(() => convertToInvoice(doc.id))} className={buttonClass.primary}>Convert to invoice</button>
          ) : null}
          {!isQuote && doc.status === "paid" ? (
            <button type="button" disabled={pending} onClick={() => run(() => setStatus(doc.id, "issued"), "Marked as unpaid.")} className={buttonClass.secondary}>Mark as unpaid</button>
          ) : null}
          <button type="button" disabled={pending} onClick={() => run(() => duplicateDocument(doc.id))} className={buttonClass.secondary}>Make a copy</button>
          {isQuote && open ? (
            <button type="button" disabled={pending} onClick={() => run(() => setStatus(doc.id, "declined"), "Marked as declined.")} className={buttonClass.secondary}>Customer declined</button>
          ) : null}
          {open ? <ConfirmButton label={`Cancel ${label}`} confirmLabel={`Cancel ${doc.number}`} action={() => setStatus(doc.id, "cancelled")} /> : null}
        </div>
        <p className="text-xs text-faint">Issued {label}s can&apos;t be edited, so the number always matches what the customer has. To change one, cancel it and make a copy.</p>
      </Panel>
    </div>
  );
}
