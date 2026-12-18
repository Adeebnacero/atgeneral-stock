import type { PostgrestError } from "@supabase/supabase-js";

export type FormState = { error?: string; fieldErrors?: Record<string, string>; saved?: boolean };

/** Trimmed text, or null when empty. */
export function text(form: FormData, key: string): string | null {
  const v = form.get(key);
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t === "" ? null : t;
}

/** A number, null when empty, or NaN when it isn't a number. Accepts "12,5" and "R 12.50". */
export function num(form: FormData, key: string): number | null {
  const t = text(form, key);
  if (t === null) return null;
  const n = Number(t.replace(/^R\s*/i, "").replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(n) ? n : NaN;
}

export function isUuid(v: unknown): v is string {
  return typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
}

/** Plain-language messages for database errors. */
export function dbMessage(error: PostgrestError, what: { duplicate?: string; inUse?: string } = {}): string {
  switch (error.code) {
    case "23505":
      return what.duplicate ?? "That already exists.";
    case "23503":
      return what.inUse ?? "Something else still uses this, so it can't be removed.";
    case "23514":
      // Our own rules raise readable messages; built-in checks don't.
      return /^[A-Z][^_]*$/.test(error.message) ? error.message : "One of the values isn't allowed. Check the form.";
    case "42501":
      return "Your account isn't allowed to make this change.";
    default:
      return "Couldn't save. Try again.";
  }
}
