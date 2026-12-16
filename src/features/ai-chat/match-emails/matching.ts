import { PROPERTY_TYPES, type PropertyType } from "@/config/search-options";
import { formatPrice, formatRent, type Translate } from "@/lib/format";

/**
 * Which new homes and projects go into a buyer's match email (ADR-250), as pure functions so each rule is tested on its
 * own. Code only does the facts: the buyer's remembered needs (ADR-249) are the filters, the search is the site's own
 * (the chat's home and project search, run as a guest would, so only approved, published listings and their public
 * columns come back), and this file keeps the ones listed since the last day, leaves out the ones the buyer said are
 * not for them (and the ones they already liked), and keeps the newest few.
 */

/** The most homes and projects one email lists (owner, 14 Dec 2026: at most 6). */
export const MATCH_EMAIL_MAX = 6;

/** The remembered needs, as the job's read gives them (`match_email_recipients`). */
export interface MatchNeeds {
  readonly areas: readonly string[];
  readonly city: string | null;
  readonly kinds: readonly PropertyType[];
  readonly bedrooms: number | null;
  readonly budgetMin: number | null;
  readonly budgetMax: number | null;
  readonly deal: "sale" | "rent" | null;
  readonly status: string | null;
}

/** One buyer the job may email. The address is only ever handed to the mail sender. */
export interface MatchRecipient {
  readonly userId: string;
  readonly email: string;
  readonly needs: MatchNeeds;
  /** Listing keys to leave out: the ones they said are not for them, and the ones they liked already. */
  readonly leaveOut: readonly string[];
  /** New listings count from here (an ISO time): one day ago, or the last email when that is later. */
  readonly since: string;
}

/** A home or a project the search found, with what the email says about it. */
export interface MatchCandidate {
  /** `home:<short id>` or `project:<slug>`, the keys the memory keeps. */
  readonly key: string;
  /** When it went live (ISO), or null when not known: an unknown time is never new. */
  readonly listedAt: string | null;
  /** The title or the project's name: the lister's words, cleaned to one plain line. */
  readonly title: string;
  readonly place: string | null;
  /** The price as the site writes it, or null when there is none to show. */
  readonly priceText: string | null;
  /** The page on this site, from the root (`/properties/…`, `/projects/…`). */
  readonly path: string;
}

/**
 * Whether the needs are enough to match on: at least a place (an area or a city). Without one, "new homes that match"
 * would be every new home in the state, which nobody asked for.
 */
export function hasMatchFilters(needs: MatchNeeds): boolean {
  return needs.areas.length > 0 || needs.city !== null;
}

/** The kinds as the search takes them: null searches every kind. */
export function searchKinds(needs: MatchNeeds): readonly PropertyType[] | null {
  const kinds = needs.kinds.filter((kind) => PROPERTY_TYPES.includes(kind)).slice(0, 3);
  return kinds.length > 0 ? kinds : null;
}

/** The places one search per place is run for: each area, or the city alone when no area is kept. */
export function searchPlaces(needs: MatchNeeds): readonly (string | null)[] {
  return needs.areas.length > 0 ? needs.areas : [null];
}

/**
 * The candidates the email lists: listed since `since`, not left out, each once, newest first, at most six. A listing
 * with no time, or a time that cannot be read, is not counted as new.
 */
export function pickMatches(
  candidates: readonly MatchCandidate[],
  recipient: Pick<MatchRecipient, "leaveOut" | "since">,
): MatchCandidate[] {
  const since = Date.parse(recipient.since);
  if (Number.isNaN(since)) return [];
  const leaveOut = new Set(recipient.leaveOut);
  const seen = new Set<string>();
  const fresh: { candidate: MatchCandidate; at: number }[] = [];
  for (const candidate of candidates) {
    if (leaveOut.has(candidate.key) || seen.has(candidate.key)) continue;
    const at = candidate.listedAt === null ? Number.NaN : Date.parse(candidate.listedAt);
    if (Number.isNaN(at) || at < since) continue;
    seen.add(candidate.key);
    fresh.push({ candidate, at });
  }
  fresh.sort(
    (left, right) => right.at - left.at || left.candidate.key.localeCompare(right.candidate.key),
  );
  return fresh.slice(0, MATCH_EMAIL_MAX).map((entry) => entry.candidate);
}

/** A home's price as the site writes it: a sale price, or a monthly rent. */
export function homePriceText(
  translate: Translate,
  listingType: "sale" | "rent",
  price: number,
): string | null {
  if (price <= 0) return null;
  return listingType === "rent"
    ? formatRent(translate, "en", price)
    : formatPrice(translate, "en", price);
}
