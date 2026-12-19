"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { ConfirmButton } from "@/components/ConfirmButton";
import { Field, FormMessage, Panel, buttonClass, inputClass } from "@/components/ui";
import { rand } from "@/lib/money";
import { cancelCount, postCount, saveCounts } from "../../actions";

type Row = { id: string; productId: string; name: string; sku: string; system: number; avgCost: number; counted: number | null };

export function CountSheet({ countId, status, rows, today }: { countId: string; status: "open" | "posted" | "cancelled"; rows: Row[]; today: string }) {
  const router = useRouter();
  const open = status === "open";
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(rows.map((r) => [r.id, r.counted === null ? "" : String(r.counted)])));
  const [saved, setSaved] = useState<Record<string, string>>(values);
  const [filter, setFilter] = useState("");
  const [onlyDiff, setOnlyDiff] = useState(false);
  const [postOn, setPostOn] = useState(today);
  const [msg, setMsg] = useState<{ error?: string; saved?: string }>({});
  const [pending, start] = useTransition();

  const parsed = (id: string): number | null | "bad" => {
    const v = (values[id] ?? "").trim();
    if (v === "") return null;
    const n = Number(v);
    return Number.isInteger(n) && n >= 0 ? n : "bad";
  };
  const stats = useMemo(() => {
    let counted = 0, units = 0, value = 0, diffs = 0;
    for (const r of rows) {
      const c = parsed(r.id);
      if (c === null || c === "bad") continue;
      counted++;
      const d = c - r.system;
      if (d !== 0) diffs++;
      units += d;
      value += d * r.avgCost;
    }
    return { counted, units, value, diffs };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [values, rows]);
  const dirty = rows.some((r) => (values[r.id] ?? "") !== (saved[r.id] ?? ""));
  const term = filter.trim().toLowerCase();
  const shown = rows.filter((r) => {
    if (term && !r.name.toLowerCase().includes(term) && !r.sku.toLowerCase().includes(term)) return false;
    if (onlyDiff) { const c = parsed(r.id); return typeof c === "number" && c !== r.system; }
    return true;
  });

  const save = async (): Promise<boolean> => {
    if (rows.some((r) => parsed(r.id) === "bad")) { setMsg({ error: "Counts must be whole numbers, 0 or more." }); return false; }
    const changed = rows.filter((r) => (values[r.id] ?? "") !== (saved[r.id] ?? "")).map((r) => ({ id: r.id, counted: parsed(r.id) as number | null }));
    if (!changed.length) return true;
    const res = await saveCounts(countId, changed);
    if (res.error) { setMsg({ error: res.error }); return false; }
    setSaved(values);
    return true;
  };

  return (
    <div className="flex flex-col gap-5">
      {open ? (
        <Panel>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="text-sm">
              <p className="font-semibold text-strong">{stats.counted} of {rows.length} counted · {stats.diffs} difference{stats.diffs === 1 ? "" : "s"}</p>
              <p className="text-muted">Net {stats.units > 0 ? "+" : ""}{stats.units} units, about {rand(stats.value)} at cost. Lines left blank aren&apos;t changed.</p>
            </div>
            <div className="flex flex-wrap items-end gap-2">
              <button type="button" disabled={pending || !dirty} className={buttonClass.secondary}
                onClick={() => { setMsg({}); start(async () => { if (await save()) setMsg({ saved: "Counts saved. You can come back and carry on later." }); }); }}>
                {dirty ? "Save counts" : "Saved"}
              </button>
              <Field label="Count date" htmlFor="post_on"><input id="post_on" type="date" value={postOn} max={today} onChange={(e) => setPostOn(e.target.value)} className={inputClass + " w-auto"} /></Field>
              <button type="button" disabled={pending || stats.counted === 0} className={buttonClass.primary}
                onClick={() => { setMsg({}); start(async () => {
                  if (!(await save())) return;
                  const res = await postCount(countId, postOn);
                  if (res.error) setMsg({ error: res.error });
                  else router.refresh();
                }); }}>
                {pending ? "Working…" : `Post ${stats.diffs} correction${stats.diffs === 1 ? "" : "s"}`}
              </button>
            </div>
          </div>
          <FormMessage error={msg.error} saved={msg.saved} />
        </Panel>
      ) : null}

      <Panel>
        <div className="flex flex-wrap items-center gap-3">
          <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Find a product" aria-label="Find a product" className={inputClass + " max-w-xs"} />
          <label className="flex min-h-11 items-center gap-2 text-sm text-fg2"><input type="checkbox" checked={onlyDiff} onChange={(e) => setOnlyDiff(e.target.checked)} /> Only differences</label>
        </div>
        <div className="-mx-5 overflow-x-auto sm:-mx-6">
          <table className="w-full min-w-[560px] text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs font-semibold tracking-wide text-faint uppercase">
                <th className="px-5 py-2.5 sm:px-6">Product</th>
                <th className="px-3 py-2.5 text-right">{open ? "System has" : "System had"}</th>
                <th className="px-3 py-2.5 text-right">Counted</th>
                <th className="px-5 py-2.5 text-right sm:px-6">Difference</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => {
                const c = parsed(r.id);
                const d = typeof c === "number" ? c - r.system : null;
                return (
                  <tr key={r.id} className="border-b border-line last:border-b-0">
                    <td className="px-5 py-2 sm:px-6"><p className="font-semibold text-strong">{r.name}</p><p className="text-xs text-faint">{r.sku}</p></td>
                    <td className="px-3 py-2 text-right text-muted">{r.system}</td>
                    <td className="px-3 py-2 text-right">
                      {open ? (
                        <input inputMode="numeric" aria-label={`Counted ${r.name}`} value={values[r.id] ?? ""} onChange={(e) => setValues({ ...values, [r.id]: e.target.value })}
                          className={inputClass + " ml-auto w-24 text-right" + (c === "bad" ? " border-neg" : "")} />
                      ) : <span className="font-semibold text-strong">{r.counted ?? "—"}</span>}
                    </td>
                    <td className={"px-5 py-2 text-right font-semibold sm:px-6 " + (d === null || d === 0 ? "text-faint" : d < 0 ? "text-neg" : "text-acct")}>
                      {d === null ? "—" : d === 0 ? "0" : `${d > 0 ? "+" : ""}${d}`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!shown.length ? <p className="text-sm text-faint">Nothing matches.</p> : null}
      </Panel>

      {open ? (
        <div><ConfirmButton label="Cancel this stock take" confirmLabel="Cancel stock take" action={() => cancelCount(countId)} onDone={() => router.refresh()} /></div>
      ) : status === "posted" ? (
        <p className="text-sm text-muted">Posted. Differences were corrected in stock and recorded on each product&apos;s history.</p>
      ) : <p className="text-sm text-muted">Cancelled. Nothing was changed.</p>}
    </div>
  );
}
