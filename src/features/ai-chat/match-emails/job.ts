import { createHash, timingSafeEqual } from "node:crypto";
import type { Translate } from "@/lib/format";
import type { MailMessage } from "@/server/mail";
import { matchEmail, stopLink } from "./email";
import {
  hasMatchFilters,
  pickMatches,
  type MatchCandidate,
  type MatchNeeds,
  type MatchRecipient,
} from "./matching";
import { signStopToken } from "./token";

/**
 * The nightly match emails (ADR-250), with every outside part handed in, so the whole run is tested with fakes. The
 * order is fixed: the job's token first (nothing else is read for a wrong one), then the switches, then the buyers a
 * page at a time. For each: needs with a place, the site's search, the new ones, one email only when there is at least
 * one, then the time of the email, so a second run the same night sends nothing twice. One buyer's failure never stops
 * the others. The result is counts only: never an address, a need or a listing.
 */

/** Buyers read at a time, and the most one run handles (the rest wait for the next night). */
export const MATCH_EMAILS_PAGE = 200;
export const MATCH_EMAILS_PER_RUN = 1000;
/** Buyers searched for at the same time. */
export const MATCH_EMAILS_AT_ONCE = 4;

export interface MatchEmailsJobDeps {
  /** The token the scheduled job must send, or null when none is set (then nobody is let in). */
  readToken(): Promise<string | null>;
  /** True only when every switch the emails need is on (`FLAG_AI_MATCH_EMAILS` and the ones under it). */
  readonly enabled: boolean;
  /** The secret the stop links are signed with; without it no email is sent (it could not be stopped). */
  readonly stopSecret: string | undefined;
  readonly siteUrl: string;
  readonly translate: Translate;
  /**
   * One page of buyers after the id `after`: the ones that fit, how many rows were read (a row that does not fit is
   * skipped, never emailed) and the id of the last row read, from which the next page goes on.
   */
  recipients(after: string | null, limit: number): Promise<RecipientPage>;
  /** What the site's search lists for the needs, or null when the search failed. */
  candidates(needs: MatchNeeds): Promise<readonly MatchCandidate[] | null>;
  send(message: MailMessage): Promise<void>;
  markSent(userId: string): Promise<void>;
}

export interface RecipientPage {
  readonly recipients: readonly MatchRecipient[];
  readonly rows: number;
  readonly last: string | null;
}

export interface MatchEmailsCounts {
  /** Buyers looked at. */
  readonly buyers: number;
  readonly sent: number;
  /** Nothing new matched, so no email. */
  readonly nothingNew: number;
  /** No place kept, so nothing to match on. */
  readonly noPlace: number;
  /** The search or the send failed for them. */
  readonly failed: number;
}

export type MatchEmailsResult =
  | { readonly allowed: false }
  | { readonly allowed: true; readonly off: true }
  | ({ readonly allowed: true; readonly off: false } & MatchEmailsCounts);

/** Compares two secrets without leaking, through the length or the first difference, how close a guess was. */
export function sameSecret(provided: string, expected: string): boolean {
  const left = createHash("sha256").update(provided).digest();
  const right = createHash("sha256").update(expected).digest();
  return timingSafeEqual(left, right);
}

type Outcome = "sent" | "nothingNew" | "noPlace" | "failed";

async function emailOne(deps: MatchEmailsJobDeps, recipient: MatchRecipient): Promise<Outcome> {
  if (!hasMatchFilters(recipient.needs)) return "noPlace";
  const secret = deps.stopSecret;
  if (secret === undefined) return "failed";
  try {
    const candidates = await deps.candidates(recipient.needs);
    if (candidates === null) return "failed";
    const matches = pickMatches(candidates, recipient);
    if (matches.length === 0) return "nothingNew";
    await deps.send(
      matchEmail({
        to: recipient.email,
        matches,
        siteUrl: deps.siteUrl,
        stopUrl: stopLink(deps.siteUrl, signStopToken(recipient.userId, secret)),
        translate: deps.translate,
      }),
    );
  } catch {
    return "failed";
  }
  try {
    await deps.markSent(recipient.userId);
  } catch {
    // The email went; only the time was not kept, so the next run may list the same homes once more.
  }
  return "sent";
}

export async function runMatchEmails(
  deps: MatchEmailsJobDeps,
  providedToken: string | null,
): Promise<MatchEmailsResult> {
  const expected = await deps.readToken();
  if (!expected || !providedToken || !sameSecret(providedToken, expected)) {
    return { allowed: false };
  }
  if (!deps.enabled || deps.stopSecret === undefined) return { allowed: true, off: true };
  const counts: Record<Outcome, number> = { sent: 0, nothingNew: 0, noPlace: 0, failed: 0 };
  let buyers = 0;
  let after: string | null = null;
  while (buyers < MATCH_EMAILS_PER_RUN) {
    const limit = Math.min(MATCH_EMAILS_PAGE, MATCH_EMAILS_PER_RUN - buyers);
    const page = await deps.recipients(after, limit);
    if (page.rows === 0) break;
    const { recipients } = page;
    for (let start = 0; start < recipients.length; start += MATCH_EMAILS_AT_ONCE) {
      const batch = recipients.slice(start, start + MATCH_EMAILS_AT_ONCE);
      const outcomes = await Promise.all(batch.map((recipient) => emailOne(deps, recipient)));
      for (const outcome of outcomes) counts[outcome] += 1;
    }
    // A row that did not fit counts as a failure: it was looked at and not emailed.
    counts.failed += page.rows - recipients.length;
    buyers += page.rows;
    after = page.last;
    if (page.rows < limit || after === null) break;
  }
  return { allowed: true, off: false, buyers, ...counts };
}
