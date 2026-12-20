import { NextResponse, type NextRequest } from "next/server";
import { resolvePeriod } from "@/lib/periods";
import { loadReport, parseView, toCsv } from "@/lib/reports";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

/** The report on screen as a CSV download: same view, grouping and period. */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new NextResponse("Sign in first", { status: 401 });
  const q = request.nextUrl.searchParams;
  const view = parseView(q.get("view") ?? undefined);
  const period = resolvePeriod({ period: q.get("period") ?? undefined, from: q.get("from") ?? undefined, to: q.get("to") ?? undefined });
  const report = await loadReport(supabase, view, period, q.get("group") ?? undefined);
  if (report.error) return new NextResponse(report.error, { status: 400 });
  const slug = report.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const name = `atgeneral-${slug}${report.usesPeriod ? `-${period.from}-to-${period.to}` : ""}.csv`;
  return new NextResponse(toCsv(report), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
