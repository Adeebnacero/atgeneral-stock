"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { emailConfigured, sendMail } from "@/lib/email";
import { dbMessage } from "@/lib/forms";
import { pdfFileName, renderDocumentPdf } from "@/lib/pdf/DocumentPdf";
import { loadPdfInput } from "@/lib/pdf/load";
import { createClient } from "@/lib/supabase/server";

const schema = z.object({
  id: z.uuid(),
  to: z.email("Enter the customer's email address."),
  cc: z.union([z.literal(""), z.email("The copy-to address doesn't look right.")]),
  subject: z.string().trim().min(1, "Add a subject.").max(200),
  message: z.string().trim().max(5000),
});

export async function emailDocument(input: z.input<typeof schema>): Promise<{ error?: string }> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the email details." };
  if (!emailConfigured()) return { error: "Email isn't set up yet. See the steps on this page." };
  const m = parsed.data;

  const supabase = await createClient();
  const pdfInput = await loadPdfInput(supabase, m.id);
  if (!pdfInput) return { error: "Unknown document." };
  if (pdfInput.doc.status === "draft") return { error: "Issue it first, so it has a number." };

  try {
    const pdf = await renderDocumentPdf(pdfInput);
    await sendMail({
      to: m.to, cc: m.cc, subject: m.subject, text: m.message,
      fromName: pdfInput.biz?.trading_name ?? "ATGeneral", replyTo: pdfInput.biz?.email ?? undefined,
      attachment: { filename: pdfFileName(pdfInput.doc, pdfInput.biz), content: pdf },
    });
  } catch (e) {
    console.error("email failed", e);
    return { error: "The email couldn't be sent. Check the email settings in Vercel, then try again." };
  }

  const { error } = await supabase.from("documents").update({ sent_at: new Date().toISOString(), sent_to: m.to }).eq("id", m.id);
  if (error) return { error: `Sent, but couldn't record it: ${dbMessage(error)}` };
  revalidatePath(`/invoices/${m.id}`);
  revalidatePath("/invoices");
  return {};
}
