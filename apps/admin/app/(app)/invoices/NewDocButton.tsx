"use client";

import { useState, useTransition } from "react";
import { buttonClass } from "@/components/ui";
import { createDocument } from "./actions";

export function NewDocButton({ kind, customerId, primary = true }: { kind: "quote" | "invoice"; customerId?: string; primary?: boolean }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  return (
    <span className="inline-flex flex-col">
      <button type="button" disabled={pending} className={primary ? buttonClass.primary : buttonClass.secondary}
        onClick={() => start(async () => { const r = await createDocument(kind, customerId); if (r?.error) setError(r.error); })}>
        {pending ? "Starting…" : kind === "quote" ? "+ New quote" : "+ New invoice"}
      </button>
      {error ? <span role="alert" className="text-xs text-neg">{error}</span> : null}
    </span>
  );
}
