import { Badge } from "@/components/ui";

export function ShipmentStatus({ status, isImport, billIn }: { status: string | null; isImport: boolean | null; billIn: boolean }) {
  if (status === "received") return <Badge tone="accent">Received</Badge>;
  if (isImport && !billIn) return <Badge tone="import">Waiting for customs bill</Badge>;
  return <Badge tone="warn">Ready to receive</Badge>;
}
