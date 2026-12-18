"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { THEME_COOKIE, parseTheme, type Theme } from "@/lib/theme";

export async function saveTheme(value: Theme): Promise<{ ok: boolean }> {
  const theme = parseTheme(value);
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false };

  const { error } = await supabase
    .from("user_preferences")
    .upsert({ user_id: user.id, theme }, { onConflict: "user_id" });
  if (error) return { ok: false };

  (await cookies()).set(THEME_COOKIE, theme, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  revalidatePath("/", "layout");
  return { ok: true };
}
