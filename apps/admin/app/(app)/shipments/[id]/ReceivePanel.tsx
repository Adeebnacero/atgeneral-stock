"use client";

import { Field, FormMessage, Panel, buttonClass, inputClass } from "@/components/ui";
import { useFormAction } from "@/lib/useFormAction";
import { receiveShipment } from "../actions";

export function ReceivePanel({ id, missing, today }: { id: string; missing: string[]; today: string }) {
  const { state, pending, formRef, onSubmit } = useFormAction(receiveShipment);
  const ready = missing.length === 0;
  return (
    <Panel title="Receive stock" intro="Adds the items to stock at the landed cost shown, and locks the shipment.">
      {!ready ? (
        <ul className="flex flex-col gap-1.5 text-sm text-muted">
          {missing.map((m) => (
            <li key={m} className="flex gap-2"><span aria-hidden="true" className="text-warn">●</span>{m}</li>
          ))}
        </ul>
      ) : null}
      <form ref={formRef} onSubmit={onSubmit} className="flex flex-wrap items-end gap-3">
        <input type="hidden" name="id" value={id} />
        <Field label="Date it arrived" htmlFor="received_on" error={state.fieldErrors?.received_on}>
          <input id="received_on" name="received_on" type="date" defaultValue={today} max={today} className={inputClass + " w-auto"} />
        </Field>
        <button type="submit" disabled={!ready || pending} className={buttonClass.primary}>{pending ? "Receiving…" : "Receive stock"}</button>
      </form>
      <FormMessage error={state.error} />
    </Panel>
  );
}
