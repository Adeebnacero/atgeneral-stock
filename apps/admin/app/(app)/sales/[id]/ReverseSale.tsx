"use client";

import { useRouter } from "next/navigation";
import { ConfirmButton } from "@/components/ConfirmButton";
import { reverseSale } from "../actions";

export function ReverseSale({ id, reference }: { id: string; reference: string }) {
  const router = useRouter();
  return <ConfirmButton label="Reverse this sale" confirmLabel={`Reverse ${reference}`} action={() => reverseSale(id)} onDone={() => router.replace(`/sales/${id}`)} />;
}
