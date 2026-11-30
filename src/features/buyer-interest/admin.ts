import "server-only";
import { createServerSupabase } from "@/server/supabase/server";
import { logger } from "@/server/logger";
import {
  buyerInterestRowSchema,
  SHARE_OUTCOMES,
  type BuyerInterestDbRow,
  type CloseInterestInput,
  type ShareInterestInput,
  type ShareOutcome,
} from "./schemas";

/**
 * The admin's Buyer interest page (ADR-226), as the signed-in admin: the rows, Send to builder and Dismiss / Restore.
 * The database functions check that the caller is the admin and keep every rule; a share the rules refuse comes back
 * as the reason, so the page can say why, never as an error.
 */

/**
 * The rows of the Open tab, or of the Closed tab, with the time they were read (the page's "last 30 days" rule for a
 * direct enquiry is as of then). A row it cannot read is left out and logged.
 */
export async function getBuyerInterestRows(
  closed: boolean,
): Promise<{ rows: BuyerInterestDbRow[]; now: number }> {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("admin_buyer_interest", { p_closed: closed });
  if (error) {
    logger.error("buyer interest rows could not be read", { errorCode: error.code });
    throw error;
  }
  const rows: BuyerInterestDbRow[] = [];
  let skipped = 0;
  for (const row of data ?? []) {
    const parsed = buyerInterestRowSchema.safeParse(row);
    if (parsed.success) rows.push(parsed.data);
    else skipped += 1;
  }
  if (skipped > 0) logger.warn("buyer interest rows left out", { skipped });
  return { rows, now: Date.now() };
}

/** The rule a refused share names (`interest.week_limit` and so on), or null for any other failure. */
export function shareRefusal(message: string | undefined): ShareOutcome | null {
  const name = /^interest\.([a-z_]+)$/.exec(message ?? "")?.[1];
  if (name === undefined || name === "shared") return null;
  return (SHARE_OUTCOMES as readonly string[]).includes(name) ? (name as ShareOutcome) : null;
}

export interface AdminInterestStore {
  share(input: ShareInterestInput): Promise<{ error: { message?: string } | null }>;
  close(input: CloseInterestInput): Promise<{ error: { message?: string } | null }>;
}

export async function adminInterestStore(): Promise<AdminInterestStore> {
  const supabase = await createServerSupabase();
  return {
    async share(input) {
      const { error } = await supabase.rpc("admin_share_interest", {
        p_user_id: input.userId,
        p_kind: input.kind,
        p_key: input.key,
        ...(input.note ? { p_note: input.note } : {}),
      });
      return { error };
    },
    async close(input) {
      const { error } = await supabase.rpc("admin_close_interest", {
        p_user_id: input.userId,
        p_kind: input.kind,
        p_key: input.key,
        p_closed: input.closed,
      });
      return { error };
    },
  };
}

/** Sends the customer to the builder or agent, or answers which rule refused it. Other failures throw. */
export async function shareInterest(
  store: AdminInterestStore,
  input: ShareInterestInput,
): Promise<{ outcome: ShareOutcome }> {
  const { error } = await store.share(input);
  if (error === null) return { outcome: "shared" };
  const refusal = shareRefusal(error.message);
  if (refusal === null) throw error;
  return { outcome: refusal };
}

/** Moves a row to the Closed tab or brings it back. A customer or home that is not there is "not found". */
export async function closeInterest(
  store: AdminInterestStore,
  input: CloseInterestInput,
): Promise<{ closed: boolean } | { outcome: "not_found" }> {
  const { error } = await store.close(input);
  if (error === null) return { closed: input.closed };
  if (shareRefusal(error.message) === "not_found") return { outcome: "not_found" };
  throw error;
}
