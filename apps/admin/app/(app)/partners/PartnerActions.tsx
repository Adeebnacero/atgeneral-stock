"use client";

import { useTransition } from "react";
import { ConfirmButton } from "@/components/ConfirmButton";
import { buttonClass } from "@/components/ui";
import { deletePartner, setPartnerActive } from "./actions";

export function PartnerActions({ id, name, active }: { id: string; name: string; active: boolean }) {
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" disabled={pending} className={buttonClass.secondary} onClick={() => start(async () => { await setPartnerActive(id, !active); })}>
        {active ? "Archive" : "Restore"}
      </button>
      <ConfirmButton label="Delete" confirmLabel={`Delete ${name}`} action={() => deletePartner(id)} />
    </div>
  );
}
