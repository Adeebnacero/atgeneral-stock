"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "@atg/db";

/** Browser client, used only to upload product photos straight to storage. */
export function createClient() {
  return createBrowserClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  );
}
