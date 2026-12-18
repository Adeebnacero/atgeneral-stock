"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Field, FormMessage, Panel, buttonClass, inputClass, pct } from "@/components/ui";
import { useFormAction } from "@/lib/useFormAction";
import { saveCategory } from "./actions";

export type CategoryOption = {
  id: string; path: string; depth: number; ancestorIds: string[];
  effectiveMarkup: number | null; effectiveDuty: number | null;
};

type Initial = {
  id?: string; name?: string; parent_id: string | null;
  markup_pct?: number | null; default_duty_pct?: number | null;
  hasChildrenDepth: number;
};

export function CategoryForm({ options, initial }: { options: CategoryOption[]; initial: Initial }) {
  const router = useRouter();
  const { state, pending, formRef, onSubmit } = useFormAction(saveCategory);
  const [parentId, setParentId] = useState(initial.parent_id ?? "");
  const editing = !!initial.id;

  useEffect(() => {
    if (!state.saved) return;
    if (editing || initial.parent_id) router.replace("/categories");
    else formRef.current?.reset();
  }, [state, router, editing, initial.parent_id, formRef]);

  // A category can't go inside itself or its own sub-categories, or deeper than three levels.
  const parentChoices = options.filter(
    (o) => o.id !== initial.id && !(initial.id && o.ancestorIds.includes(initial.id)) && o.depth + 1 + initial.hasChildrenDepth <= 3,
  );
  const parent = options.find((o) => o.id === parentId);
  const fe = state.fieldErrors ?? {};

  return (
    <Panel
      title={editing ? `Edit ${initial.name}` : parent ? `New sub-category` : "New category"}
      intro={editing ? undefined : parent ? `Goes under ${parent.path}.` : "A main group, or pick a parent to make a sub-category."}
    >
      <form ref={formRef} onSubmit={onSubmit} className="flex flex-col gap-4">
        {initial.id ? <input type="hidden" name="id" value={initial.id} /> : null}
        <Field label="Name" htmlFor="name" error={fe.name}>
          <input id="name" name="name" required maxLength={80} defaultValue={initial.name ?? ""} className={inputClass} autoFocus={!editing} />
        </Field>
        <Field label="Parent category" htmlFor="parent_id" error={fe.parent_id}>
          <select id="parent_id" name="parent_id" value={parentId} onChange={(e) => setParentId(e.target.value)} className={inputClass}>
            <option value="">None (top level)</option>
            {parentChoices.map((o) => (
              <option key={o.id} value={o.id}>{o.path}</option>
            ))}
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field
            label="Markup %" htmlFor="markup_pct" error={fe.markup_pct}
            hint={parent ? `Blank uses ${pct(parent.effectiveMarkup)}` : "Cost × (1 + markup)"}
          >
            <input
              id="markup_pct" name="markup_pct" inputMode="decimal" defaultValue={initial.markup_pct ?? ""}
              placeholder={parent ? String(parent.effectiveMarkup ?? "") : "e.g. 40"} className={inputClass}
            />
          </Field>
          <Field
            label="Customs duty %" htmlFor="default_duty_pct" error={fe.default_duty_pct}
            hint={parent ? `Blank uses ${pct(parent.effectiveDuty)}` : "Blank means 0%"}
          >
            <input
              id="default_duty_pct" name="default_duty_pct" inputMode="decimal" defaultValue={initial.default_duty_pct ?? ""}
              placeholder={parent ? String(parent.effectiveDuty ?? "") : "e.g. 20"} className={inputClass}
            />
          </Field>
        </div>
        <FormMessage error={state.error} saved={state.saved && !editing ? "Category added." : undefined} />
        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={pending} className={buttonClass.primary}>
            {pending ? "Saving…" : editing ? "Save changes" : "Add category"}
          </button>
          {editing || parent ? <Link href="/categories" className={buttonClass.secondary}>Cancel</Link> : null}
        </div>
      </form>
    </Panel>
  );
}
