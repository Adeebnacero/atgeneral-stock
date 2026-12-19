import { NextResponse, type NextRequest } from "next/server";
import { isUuid } from "@/lib/forms";
import { pdfFileName, renderDocumentPdf } from "@/lib/pdf/DocumentPdf";
import { loadPdfInput } from "@/lib/pdf/load";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) return new NextResponse("Not found", { status: 404 });
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new NextResponse("Sign in first", { status: 401 });
  const input = await loadPdfInput(supabase, id);
  if (!input) return new NextResponse("Not found", { status: 404 });

  const pdf = await renderDocumentPdf(input);
  const inline = request.nextUrl.searchParams.get("download") !== "1";
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${pdfFileName(input.doc, input.biz)}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
