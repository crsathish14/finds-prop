import "server-only";
import { ActionError } from "../actions/normalise-error";
import { createAdminSupabase } from "../supabase/admin.server";

/**
 * One enquiry or site visit sent from the AI chat's confirm card (owner, 29 Nov 2026, AI upgrade piece E), so the admin
 * page can count the chat's leads per day. No person, no phone, no listing: the kind, the time and the signed
 * proposal's id, which makes a repeated click count once. Written through the service role (the table has RLS on and
 * no client grants). It throws `INTERNAL` if the write fails; the send catches that, so a lost count never fails a send.
 */
export async function writeAiChatLead(lead: {
  readonly kind: "enquiry" | "site_visit";
  readonly proposalId: string;
}): Promise<void> {
  const client = createAdminSupabase(lead.proposalId);
  const { error } = await client
    .from("ai_chat_leads")
    .upsert(
      { kind: lead.kind, proposal_id: lead.proposalId },
      { onConflict: "proposal_id", ignoreDuplicates: true },
    );
  if (error) throw new ActionError("INTERNAL", "Could not write the chat lead");
}
