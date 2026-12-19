"use client";

import { useState, useTransition } from "react";
import { FormMessage, buttonClass, inputClass } from "@/components/ui";
import { addListItem, deleteListItem, updateListItem } from "./lists";

type Item = { id: string; name: string; active: boolean; direction?: "in" | "out" };

export function ListEditor({ table, items, label }: { table: "sales_channels" | "adjustment_reasons"; items: Item[]; label: string }) {
  const withDirection = table === "adjustment_reasons";
  const [name, setName] = useState("");
  const [direction, setDirection] = useState<"in" | "out">("out");
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();

  const run = (fn: () => Promise<{ error?: string }>, after?: () => void) => {
    setError(undefined);
    start(async () => {
      const r = await fn();
      if (r.error) setError(r.error);
      else after?.();
    });
  };

  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col divide-y divide-line text-sm">
        {items.map((i) => (
          <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
            {editing?.id === i.id ? (
              <form className="flex flex-1 gap-2" onSubmit={(e) => { e.preventDefault(); run(() => updateListItem(table, i.id, { name: editing.name }), () => setEditing(null)); }}>
                <input aria-label={`New name for ${i.name}`} value={editing.name} onChange={(e) => setEditing({ id: i.id, name: e.target.value })} maxLength={60} className={inputClass} autoFocus />
                <button disabled={pending} className={buttonClass.secondary}>Save</button>
                <button type="button" onClick={() => setEditing(null)} className="min-h-11 px-2 text-sm text-muted hover:underline">Cancel</button>
              </form>
            ) : (
              <>
                <span className={i.active ? "text-strong" : "text-faint line-through"}>
                  {i.name}
                  {withDirection ? <span className="ml-2 text-xs text-faint">{i.direction === "in" ? "adds stock" : "takes stock off"}</span> : null}
                </span>
                <span className="flex gap-1">
                  <button type="button" disabled={pending} onClick={() => setEditing({ id: i.id, name: i.name })} className="min-h-11 px-2 text-sm font-medium text-acct hover:underline">Rename</button>
                  <button type="button" disabled={pending} onClick={() => run(() => updateListItem(table, i.id, { active: !i.active }))} className="min-h-11 px-2 text-sm font-medium text-muted hover:underline">{i.active ? "Hide" : "Show"}</button>
                  <button type="button" disabled={pending} onClick={() => run(() => deleteListItem(table, i.id))} className="min-h-11 px-2 text-sm font-medium text-neg hover:underline">Remove</button>
                </span>
              </>
            )}
          </li>
        ))}
      </ul>
      <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); run(() => addListItem(table, name, direction), () => setName("")); }}>
        <input aria-label={`New ${label}`} placeholder={`Add a ${label}`} value={name} onChange={(e) => setName(e.target.value)} maxLength={60} className={inputClass + " max-w-xs flex-1"} />
        {withDirection ? (
          <select aria-label="Direction" value={direction} onChange={(e) => setDirection(e.target.value as "in" | "out")} className={inputClass + " w-auto"}>
            <option value="out">Takes stock off</option>
            <option value="in">Adds stock</option>
          </select>
        ) : null}
        <button disabled={pending || !name.trim()} className={buttonClass.secondary}>Add</button>
      </form>
      <FormMessage error={error} />
    </div>
  );
}
