"use client";

import { useState, useTransition } from "react";
import { buttonClass } from "./ui";

/** A two-step button for removals: first click asks, second click does it. Shows the error inline. */
export function ConfirmButton({ label, confirmLabel, action, disabledReason, onDone }: {
  label: string;
  confirmLabel: string;
  action: () => Promise<{ error?: string }>;
  disabledReason?: string;
  onDone?: () => void;
}) {
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();

  if (disabledReason) {
    return <span className="text-xs text-faint" title={disabledReason}>{disabledReason}</span>;
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      {asking ? (
        <>
          <button
            type="button" disabled={pending} className={buttonClass.danger}
            onClick={() => start(async () => {
              const res = await action();
              if (res.error) { setError(res.error); setAsking(false); } else { onDone?.(); }
            })}
          >
            {pending ? "Removing…" : confirmLabel}
          </button>
          <button type="button" className={buttonClass.secondary} onClick={() => setAsking(false)}>Keep</button>
        </>
      ) : (
        <button type="button" className="min-h-11 px-2 text-sm font-medium text-neg hover:underline" onClick={() => { setError(undefined); setAsking(true); }}>
          {label}
        </button>
      )}
      {error ? <span role="alert" className="text-xs text-neg">{error}</span> : null}
    </span>
  );
}
