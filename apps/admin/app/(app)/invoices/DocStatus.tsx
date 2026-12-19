import { Badge } from "@/components/ui";

export function DocStatus({ status, kind, overdue }: { status: string | null; kind: string | null; overdue?: boolean | null }) {
  if (status === "draft") return <Badge>Draft</Badge>;
  if (status === "paid") return <Badge tone="accent">Paid</Badge>;
  if (status === "accepted") return <Badge tone="accent">Accepted</Badge>;
  if (status === "declined") return <Badge>Declined</Badge>;
  if (status === "cancelled") return <Badge>Cancelled</Badge>;
  if (kind === "invoice") return overdue ? <Badge tone="warn">Overdue</Badge> : <Badge tone="import">Unpaid</Badge>;
  return <Badge tone="import">Sent</Badge>;
}
