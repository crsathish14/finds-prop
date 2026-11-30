import "server-only";
import { createServerSupabase } from "@/server/supabase/server";

/**
 * Whether the signed-in customer turned on "Let builders and agents contact me" (ADR-226), read as them (their own
 * profile row). Null when nobody is signed in or the row could not be read; the page then shows the switch off.
 */
export async function getBuilderContact(userId: string): Promise<boolean | null> {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase
    .from("profiles")
    .select("builder_contact")
    .eq("id", userId)
    .maybeSingle();
  if (error || data === null) return null;
  return data.builder_contact;
}
