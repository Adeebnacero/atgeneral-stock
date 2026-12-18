"use client";

import { useTransition } from "react";
import { removeLine } from "../actions";

export function RemoveLine({ id }: { id: string }) {
  const [pending, start] = useTransition();
  return (
    <button type="button" disabled={pending} onClick={() => start(async () => { await removeLine(id); })}
      className="min-h-10 px-1 text-xs font-medium text-neg hover:underline" aria-label="Remove item">
      {pending ? "…" : "Remove"}
    </button>
  );
}
