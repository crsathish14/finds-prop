import "server-only";
import { createAdminSupabase } from "@/server/supabase/admin.server";
import type { AdLead } from "./ad-lead-map";

/** Where the webhooks put an ad lead. A fake stands in for it in tests. */
export interface AdLeadStore {
  /** The new inbox id, or null when the platform had already sent this lead. */
  record(lead: AdLead): Promise<string | null>;
}

/**
 * The service-role store (allow-listed in docs/engineering/security.md, ADR-229): Meta and Google call the webhooks
 * with no session, and `record_ad_lead()` is for the server alone. It only ever adds a waiting (or test) lead to the
 * admin's inbox; nothing reaches a builder until the admin sends it.
 */
export function createAdLeadStore(requestId: string): AdLeadStore {
  return {
    async record(lead) {
      const supabase = createAdminSupabase(requestId);
      const { data, error } = await supabase.rpc("record_ad_lead", {
        p_platform: lead.platform,
        p_lead_id: lead.leadId,
        ...(lead.formId ? { p_form_id: lead.formId } : {}),
        ...(lead.name ? { p_name: lead.name } : {}),
        ...(lead.phone ? { p_phone: lead.phone } : {}),
        ...(lead.email ? { p_email: lead.email } : {}),
        ...(lead.message ? { p_message: lead.message } : {}),
        ...(lead.campaign ? { p_campaign: lead.campaign } : {}),
        p_is_test: lead.isTest,
      });
      if (error) throw new Error(`record_ad_lead failed: ${error.code ?? "unknown"}`);
      return data ?? null;
    },
  };
}
