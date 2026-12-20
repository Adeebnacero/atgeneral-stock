import type { createClient } from "@/lib/supabase/server";

/** The signed-in person's role, or "viewer" when unknown. */
export async function currentRole(supabase: Awaited<ReturnType<typeof createClient>>): Promise<string> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return "viewer";
  const { data } = await supabase.from("profiles").select("role").eq("user_id", user.id).maybeSingle();
  return data?.role ?? "viewer";
}
