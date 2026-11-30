import "server-only";
import { createAdminSupabase } from "../supabase/admin.server";
import { logger } from "../logger";

/**
 * Buyer interest points (ADR-226): what a signed-in customer did with a home or a project, written through the
 * service-only `record_interest()`. The database gives each action its points, keeps the "once a day" rules and adds
 * "came back on another day"; nothing here counts. A record holds the account id, a public id or slug, an action from a
 * closed list and where it happened: never message text, a search word, a name or a phone.
 */

/** The actions the server may record (the database adds `came_back` itself). */
export const INTEREST_ACTIONS = [
  "details",
  "page_view",
  "emi",
  "compare",
  "builder",
  "saved",
  "visit_days",
] as const;
export type InterestAction = (typeof INTEREST_ACTIONS)[number];

export interface InterestItem {
  readonly kind: "home" | "project";
  /** A home's public id (`short_id`) or a project's slug. */
  readonly key: string;
  readonly action: InterestAction;
  readonly source: "chat" | "site";
}

/** The most items one call sends (the database refuses more). */
export const INTEREST_ITEMS_MAX = 30;

/**
 * Records the items for one customer. It never throws: points are a side effect and must never change what the
 * customer gets, so a failure is one log line with no ids or keys (R-BE-10), and the action is simply not counted.
 */
export async function writeBuyerInterest(
  userId: string,
  items: readonly InterestItem[],
  requestId?: string,
): Promise<void> {
  if (items.length === 0) return;
  try {
    const client = createAdminSupabase(requestId);
    const { error } = await client.rpc("record_interest", {
      p_user_id: userId,
      p_items: items.slice(0, INTEREST_ITEMS_MAX).map((item) => ({
        kind: item.kind,
        key: item.key,
        action: item.action,
        source: item.source,
      })),
    });
    if (error) logger.error("buyer interest could not be recorded", { code: error.code });
  } catch (error) {
    logger.error("buyer interest could not be recorded", { error });
  }
}
