"use client";

import { useActionState } from "react";
import { signIn, type LoginState } from "./actions";

export function LoginForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(signIn, {});
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="next" value={next ?? ""} />
      <div className="flex flex-col gap-1.5">
        <label htmlFor="email" className="text-sm font-medium text-fg2">Email</label>
        <input
          id="email" name="email" type="email" autoComplete="email" required
          className="h-11 rounded-lg border border-line2 bg-panel2 px-3.5 text-strong outline-none focus:border-accent"
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="password" className="text-sm font-medium text-fg2">Password</label>
        <input
          id="password" name="password" type="password" autoComplete="current-password" required
          className="h-11 rounded-lg border border-line2 bg-panel2 px-3.5 text-strong outline-none focus:border-accent"
        />
      </div>
      {state.error ? (
        <p role="alert" className="rounded-lg bg-outb px-3 py-2 text-sm text-neg">{state.error}</p>
      ) : null}
      <button
        type="submit" disabled={pending}
        className="mt-2 h-11 rounded-lg bg-accent font-semibold text-[#0b0c0d] transition hover:brightness-110 disabled:opacity-60"
      >
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
