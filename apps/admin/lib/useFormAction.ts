"use client";

import { startTransition, useActionState, useRef, type FormEvent } from "react";
import type { FormState } from "./forms";

/**
 * Runs a server action from a form without React's automatic reset, so a form that comes back
 * with an error keeps what was typed. Call formRef.current?.reset() yourself after a save if needed.
 */
export function useFormAction(action: (prev: FormState, form: FormData) => Promise<FormState>) {
  const [state, dispatch, pending] = useActionState<FormState, FormData>(action, {});
  const formRef = useRef<HTMLFormElement>(null);
  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    startTransition(() => dispatch(data));
  }
  return { state, pending, formRef, onSubmit };
}
