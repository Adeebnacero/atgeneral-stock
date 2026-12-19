"use client";

import { Field, FormMessage, buttonClass, inputClass } from "@/components/ui";
import { useFormAction } from "@/lib/useFormAction";
import { startCount } from "../actions";

export function StartCount({ categories }: { categories: { id: string; path: string }[] }) {
  const { state, pending, formRef, onSubmit } = useFormAction(startCount);
  return (
    <form ref={formRef} onSubmit={onSubmit} className="flex flex-col gap-4">
      <Field label="What to count" htmlFor="category_id" hint="Picking a category includes its sub-categories.">
        <select id="category_id" name="category_id" defaultValue="" className={inputClass}>
          <option value="">Everything</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.path}</option>)}
        </select>
      </Field>
      <Field label="Note (optional)" htmlFor="note"><input id="note" name="note" maxLength={500} placeholder="For example: year-end count" className={inputClass} /></Field>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className={buttonClass.primary}>{pending ? "Starting…" : "Start stock take"}</button>
        <FormMessage error={state.error} />
      </div>
    </form>
  );
}
