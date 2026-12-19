"use client";

import { ConfirmButton } from "@/components/ConfirmButton";
import { deleteCustomer } from "../actions";

export function DeleteCustomer({ id, name }: { id: string; name: string }) {
  return <ConfirmButton label="Delete" confirmLabel={`Delete ${name}`} action={() => deleteCustomer(id)} />;
}
