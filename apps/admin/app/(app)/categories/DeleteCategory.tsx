"use client";

import { useRouter } from "next/navigation";
import { ConfirmButton } from "@/components/ConfirmButton";
import { deleteCategory } from "./actions";

export function DeleteCategory({ id, name, blockedReason }: { id: string; name: string; blockedReason?: string }) {
  const router = useRouter();
  return (
    <ConfirmButton
      label="Delete"
      confirmLabel={`Delete ${name}`}
      disabledReason={blockedReason}
      action={() => deleteCategory(id)}
      onDone={() => router.replace("/categories")}
    />
  );
}
