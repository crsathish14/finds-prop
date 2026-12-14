import { BEDROOM_CHOICES, PROPERTY_TYPES, type PropertyType } from "@/config/search-options";
import type { ProjectStatus } from "@/features/projects";
import { findContacts } from "../guards/personal-data";
import type { PagedSearchTool } from "../state/chat-state";
import { cleanThirdPartyLine } from "../tools/untrusted";

/**
 * What the chat remembers about a signed-in buyer who agreed (ADR-249), and the rules for it, as pure functions so each
 * one is tested on its own. Code records facts only: the needs come from the filters a search ran with (the same ones
 * the signed state keeps, ADR-206), the liked and skipped lists are public listing keys (`home:<id>`,
 * `project:<slug>`), and the move-in time and the note are what the AI wrote down through `note_buyer_need`. The
 * database holds the same rules (`customer_search_needs`), so nothing here is the only guard.
 *
 * It never holds income, a phone number, an email address or message text (owner, 13 Dec 2026).
 */

/** When the buyer wants to move in, as the AI notes it. */
export const MOVE_IN_TIMES = [
  "now",
  "within_3_months",
  "within_6_months",
  "within_a_year",
  "later",
] as const;
export type MoveInTime = (typeof MOVE_IN_TIMES)[number];

/**
 * The project statuses the memory keeps: the projects feature's own list (a test holds them equal), written here so
 * this file stays free of the feature's reads and can be used by the prompt.
 */
export const BUYER_STATUSES = [
  "new_launch",
  "under_construction",
  "ready_to_move",
] as const satisfies readonly ProjectStatus[];

/** The most keys each list keeps, newest first (owner, 13 Dec 2026). */
export const BUYER_MEMORY_LIST_MAX = 30;
/** After "No, thanks" the question waits this long (owner, 13 Dec 2026). */
export const BUYER_MEMORY_ASK_AGAIN_DAYS = 90;
/** The most areas kept, and the longest area or city name. */
export const BUYER_MEMORY_AREAS_MAX = 5;
export const BUYER_MEMORY_PLACE_MAX_CHARACTERS = 80;
/** The longest note about the family or the office. */
export const BUYER_NOTE_MAX_CHARACTERS = 120;

export interface BuyerNeeds {
  readonly areas: readonly string[];
  readonly city: string | null;
  readonly kinds: readonly PropertyType[];
  readonly bedrooms: number | null;
  readonly budgetMin: number | null;
  readonly budgetMax: number | null;
  /** Buy (`sale`) or rent. */
  readonly deal: "sale" | "rent" | null;
  readonly status: ProjectStatus | null;
  readonly moveIn: MoveInTime | null;
  readonly note: string | null;
}

/** The row as the chat reads it back. */
export interface BuyerMemory {
  readonly needs: BuyerNeeds;
  /** Saved, hearted, enquired about or a visit prepared: `home:<id>`, `project:<slug>`, newest first. */
  readonly liked: readonly string[];
  /** The kinds of the homes and projects they liked. */
  readonly likedKinds: readonly PropertyType[];
  /** The ones they said are not for them. */
  readonly skipped: readonly string[];
  readonly consentedAt: string | null;
  readonly declinedAt: string | null;
  /**
   * The daily match emails (ADR-250): on or off, the day the buyer last said no to them, and whether the line about
   * adding an email was ever shown (it shows once ever). Absent where the row was made by hand (a test) or read before
   * the columns existed: the emails are then off and the line not yet shown.
   */
  readonly emails?: {
    readonly on: boolean;
    readonly declinedAt: string | null;
    readonly noEmailShown?: boolean;
  };
}

/** What one message learned: a need that is absent keeps what was there; listed keys join the front of their list. */
export interface BuyerMemoryUpdate {
  readonly needs?: Partial<BuyerNeeds>;
  readonly liked?: readonly string[];
  readonly likedKinds?: readonly PropertyType[];
  readonly skipped?: readonly string[];
}

export const NO_NEEDS: BuyerNeeds = {
  areas: [],
  city: null,
  kinds: [],
  bedrooms: null,
  budgetMin: null,
  budgetMax: null,
  deal: null,
  status: null,
  moveIn: null,
  note: null,
};

/** A listing key, the same form the chat state keeps (`chat-state.ts`). */
const LISTING_KEY = /^(home|project):[a-z0-9-]{1,160}$/u;

export function isListingKey(key: string): boolean {
  return LISTING_KEY.test(key);
}

/** Words about pay or money, which a note must never hold (the database refuses the same). */
const MONEY_WORDS =
  /\b(income|salary|salaries|earns?|earning|take[- ]?home|in[- ]?hand|ctc|lpa|per annum|rupees?|lakhs?|lacs?|crores?)\b/iu;
const LONG_NUMBER = /\d{5,}/u;

/**
 * Whether a note about the family or the office may be kept: short, and with no contact, no long number and no word
 * about pay or money. The same rule as the database's `customer_search_needs_note` check, plus the chat's own contact
 * finder (`personal-data.ts`), so a phone written with spaces is caught too.
 */
export function noteIsSafe(note: string): boolean {
  const text = note.trim();
  if (text === "" || text.length > BUYER_NOTE_MAX_CHARACTERS) return false;
  if (text.includes("@") || text.includes("₹")) return false;
  if (LONG_NUMBER.test(text) || LONG_NUMBER.test(text.replace(/[\s-]/gu, ""))) return false;
  if (MONEY_WORDS.test(text)) return false;
  return findContacts(text).length === 0;
}

/** A place name as it may be kept: one clean line, short, with no contact or long number in it; else null. */
function placeName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const name = cleanThirdPartyLine(value, BUYER_MEMORY_PLACE_MAX_CHARACTERS);
  if (name === "" || name.includes("@") || LONG_NUMBER.test(name)) return null;
  return name;
}

function oneOf<Value extends string>(list: readonly Value[], value: unknown): Value | null {
  return typeof value === "string" && (list as readonly string[]).includes(value)
    ? (value as Value)
    : null;
}

function rupees(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : null;
}

/** The areas of a search: its locality first, then the preferred ones, each once (any case), at most five. */
function areasOf(filters: Readonly<Record<string, unknown>>): string[] {
  const listed = [
    filters.locality,
    ...(Array.isArray(filters.preferLocalities) ? filters.preferLocalities : []),
  ];
  const areas: string[] = [];
  for (const value of listed) {
    const name = placeName(value);
    if (name === null) continue;
    if (areas.some((area) => area.toLowerCase() === name.toLowerCase())) continue;
    areas.push(name);
    if (areas.length >= BUYER_MEMORY_AREAS_MAX) break;
  }
  return areas;
}

/**
 * The needs a search ran with, from its filters exactly as the tool took them (the signed state's `search`). Only what
 * the buyer gave: an empty filter is left out, so it never wipes what an earlier visit learned. A place a search was
 * around (a landmark, an office) and its free words (`keyword`) are never kept.
 */
export function needsFromSearch(
  tool: PagedSearchTool,
  filters: Readonly<Record<string, unknown>>,
): Partial<BuyerNeeds> {
  const needs: { -readonly [Key in keyof BuyerNeeds]?: BuyerNeeds[Key] } = {};
  const areas = areasOf(filters);
  if (areas.length > 0) needs.areas = areas;
  const city = placeName(filters.city);
  if (city !== null) needs.city = city;
  const kinds = Array.isArray(filters.propertyTypes)
    ? filters.propertyTypes.flatMap((kind) => {
        const known = oneOf(PROPERTY_TYPES, kind);
        return known === null ? [] : [known];
      })
    : [];
  if (kinds.length > 0) needs.kinds = [...new Set(kinds)];
  const bedrooms = filters.bhk;
  if (typeof bedrooms === "number" && BEDROOM_CHOICES.some((choice) => choice === bedrooms)) {
    needs.bedrooms = bedrooms;
  }
  const budgetMin = rupees(filters.minPrice);
  const budgetMax = rupees(filters.maxPrice);
  if (budgetMin !== null || budgetMax !== null) {
    needs.budgetMin = budgetMin;
    needs.budgetMax = budgetMax;
  }
  if (tool === "search_properties") {
    const deal = oneOf(["sale", "rent"] as const, filters.listingType);
    if (deal !== null) needs.deal = deal;
  } else {
    const status = oneOf(BUYER_STATUSES, filters.status);
    if (status !== null) needs.status = status;
  }
  return needs;
}

/** Whether a "No, thanks" is older than the wait, so the question may come again. */
function declineIsOld(declinedAt: string, now: Date): boolean {
  const declined = Date.parse(declinedAt);
  if (Number.isNaN(declined)) return false;
  return now.getTime() - declined >= BUYER_MEMORY_ASK_AGAIN_DAYS * 24 * 60 * 60 * 1000;
}

/**
 * Whether the consent question may be shown to this customer: they have not agreed, and have not said no in the last
 * 90 days. Whether it is shown on this message is the turn's choice (after a search, once per chat).
 */
export function mayAskConsent(memory: BuyerMemory | null, now: Date = new Date()): boolean {
  if (memory === null) return true;
  if (memory.consentedAt !== null) return false;
  return memory.declinedAt === null || declineIsOld(memory.declinedAt, now);
}

/** Whether a row holds anything to say back to the buyer. */
export function hasNeeds(memory: BuyerMemory): boolean {
  const { needs } = memory;
  return (
    needs.areas.length > 0 ||
    needs.city !== null ||
    needs.kinds.length > 0 ||
    needs.bedrooms !== null ||
    needs.budgetMin !== null ||
    needs.budgetMax !== null ||
    needs.deal !== null ||
    needs.status !== null ||
    needs.moveIn !== null ||
    needs.note !== null ||
    memory.liked.length > 0 ||
    memory.skipped.length > 0
  );
}

/** The newest keys first, each once, at most `max`: the same merge the database makes. */
export function newestFirst(
  added: readonly string[],
  kept: readonly string[],
  max: number = BUYER_MEMORY_LIST_MAX,
): string[] {
  const merged: string[] = [];
  for (const key of [...added, ...kept]) {
    if (!merged.includes(key)) merged.push(key);
    if (merged.length >= max) break;
  }
  return merged;
}

/**
 * What the searches use from the memory (ADR-249): the homes and projects the buyer said are not for them go lower,
 * and the kinds they liked a little higher, always inside the paid-first order (ADR-205). Listing keys and kinds only.
 */
export interface BuyerNudge {
  readonly skipped: ReadonlySet<string>;
  readonly likedKinds: ReadonlySet<string>;
}

export function buyerNudgeOf(memory: BuyerMemory | null): BuyerNudge | null {
  if (memory === null || memory.consentedAt === null) return null;
  if (memory.skipped.length === 0 && memory.likedKinds.length === 0) return null;
  return { skipped: new Set(memory.skipped), likedKinds: new Set(memory.likedKinds) };
}
