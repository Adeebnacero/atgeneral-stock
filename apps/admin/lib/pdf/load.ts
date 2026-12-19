import type { createClient } from "@/lib/supabase/server";
import type { PdfInput } from "./DocumentPdf";

export async function loadPdfInput(supabase: Awaited<ReturnType<typeof createClient>>, id: string): Promise<PdfInput | null> {
  const [{ data: doc }, { data: lines }, { data: biz }] = await Promise.all([
    supabase.from("documents").select("*").eq("id", id).maybeSingle(),
    supabase.from("document_lines").select("*").eq("document_id", id).order("sort_order"),
    supabase.from("business_profile").select("*").maybeSingle(),
  ]);
  if (!doc) return null;
  return { doc, lines: lines ?? [], biz };
}
