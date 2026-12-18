"use client";

import { useTransition } from "react";
import { ConfirmButton } from "@/components/ConfirmButton";
import { buttonClass } from "@/components/ui";
import { deleteProduct, setProductStatus } from "../actions";

export function ProductActions({ id, name, status }: { id: string; name: string; status: "active" | "archived" }) {
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" disabled={pending} className={buttonClass.secondary}
        onClick={() => start(async () => { await setProductStatus(id, status === "active" ? "archived" : "active"); })}>
        {status === "active" ? "Archive" : "Restore"}
      </button>
      <ConfirmButton label="Delete" confirmLabel={`Delete ${name}`} action={() => deleteProduct(id)} />
    </div>
  );
}
