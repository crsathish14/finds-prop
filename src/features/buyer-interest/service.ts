import "server-only";
import type { InterestItem } from "@/server/audit/buyer-interest";
import type { RecordInterestInput } from "./schemas";

/**
 * The one item a website action records (ADR-226). The database looks the home or project up, refuses one nobody can
 * see, and keeps "once a day" for a page and a comparison; with the setting off nothing is sent at all.
 */
export function siteInterestItem(input: RecordInterestInput): InterestItem {
  return { kind: input.kind, key: input.key, action: input.action, source: "site" };
}

export interface RecordInterestDeps {
  readonly enabled: boolean;
  write(userId: string, items: readonly InterestItem[], requestId: string): Promise<void>;
}

/** Records the item for the signed-in customer; with the setting off it does nothing and says so. */
export async function recordSiteInterest(
  deps: RecordInterestDeps,
  userId: string,
  input: RecordInterestInput,
  requestId: string,
): Promise<{ recorded: boolean }> {
  if (!deps.enabled) return { recorded: false };
  await deps.write(userId, [siteInterestItem(input)], requestId);
  return { recorded: true };
}
