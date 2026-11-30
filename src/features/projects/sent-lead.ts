import "server-only";
import { unstable_rethrow } from "next/navigation";
import { logger } from "@/server/logger";
import { createServerSupabase } from "@/server/supabase/server";

/**
 * Whether the signed-in customer already sent an enquiry or asked for a site visit about this project (ADR-225), so
 * the project page shows its "sent" confirmation after a refresh instead of an empty form. It reads only the
 * caller's own leads (`my_project_leads()`, as the customer through their cookies). A failed read answers false:
 * the form is shown, and nothing is lost.
 */
export async function hasSentProjectLead(slug: string): Promise<boolean> {
  try {
    const supabase = await createServerSupabase();
    const { data, error } = await supabase
      .rpc("my_project_leads")
      .select("id")
      .eq("project_slug", slug)
      .limit(1);
    if (error) {
      logger.warn("the customer's earlier project lead could not be read, the form is shown", {
        errorCode: error.code,
      });
      return false;
    }
    return data.length > 0;
  } catch (error) {
    // Next.js uses thrown signals for prerendering and redirects; they are not failures to read.
    unstable_rethrow(error);
    logger.warn("the customer's earlier project lead could not be read, the form is shown");
    return false;
  }
}
