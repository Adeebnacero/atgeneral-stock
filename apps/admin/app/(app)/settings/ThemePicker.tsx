"use client";

import { useState, useTransition } from "react";
import type { Theme } from "@/lib/theme";
import { saveTheme } from "./actions";

const OPTIONS: { id: Theme; label: string; note: string; side: string; bg: string; card: string }[] = [
  { id: "dark", label: "Dark", note: "Easy on the eyes in the warehouse", side: "#131416", bg: "#0e0f10", card: "#222427" },
  { id: "light", label: "Light", note: "Bright, classic office look", side: "#ffffff", bg: "#f4f5f2", card: "#e3e5e0" },
  { id: "system", label: "Match device", note: "Follows your computer or phone", side: "#131416", bg: "#f4f5f2", card: "#e3e5e0" },
];

function applyTheme(t: Theme) {
  document.documentElement.setAttribute("data-theme", t);
}

export function ThemePicker({ initial }: { initial: Theme }) {
  const [theme, setTheme] = useState<Theme>(initial);
  const [pending, start] = useTransition();
  const [error, setError] = useState(false);

  function choose(next: Theme) {
    const previous = theme;
    setTheme(next);
    setError(false);
    applyTheme(next);
    start(async () => {
      const res = await saveTheme(next);
      if (!res.ok) {
        setTheme(previous);
        applyTheme(previous);
        setError(true);
      }
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <div role="radiogroup" aria-label="Theme" className="flex flex-wrap gap-3">
        {OPTIONS.map((o) => {
          const on = theme === o.id;
          return (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => choose(o.id)}
              className={
                "flex flex-[1_1_160px] flex-col gap-2.5 rounded-xl border-2 bg-panel p-3 text-left transition " +
                (on ? "border-accent shadow-[0_0_0_3px_var(--atg-accs)]" : "border-line2 hover:border-faint")
              }
            >
              <span aria-hidden="true" className="flex h-20 overflow-hidden rounded-lg border border-line2">
                <span className="flex w-[30%] flex-col gap-1.5 px-2 py-2.5" style={{ background: o.side }}>
                  <span className="h-1.5 rounded-full bg-accent" />
                  <span className="h-1.5 rounded-full opacity-40" style={{ background: o.card }} />
                  <span className="h-1.5 rounded-full opacity-40" style={{ background: o.card }} />
                </span>
                <span className="flex flex-1 gap-1.5 p-2.5" style={{ background: o.bg }}>
                  <span className="flex-1 rounded" style={{ background: o.card }} />
                  <span className="flex-1 rounded" style={{ background: o.card }} />
                </span>
              </span>
              <span className="flex flex-col">
                <span className="text-sm font-semibold text-strong">{o.label}</span>
                <span className="text-[13px] text-faint">{o.note}</span>
              </span>
            </button>
          );
        })}
      </div>
      <p aria-live="polite" className="min-h-5 text-[13px] text-faint">
        {error ? <span className="text-neg">Couldn&apos;t save your theme. Try again.</span> : pending ? "Saving…" : "Saved to your account."}
      </p>
    </div>
  );
}
