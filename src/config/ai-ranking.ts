/**
 * The numbers of the AI search ranking (ADR-205), in one file: what counts as a good match, how much each part of the
 * fit weighs, the order of the promotion tiers, and the slightly-above-budget slot. Nothing in the ranking code or the
 * prompt repeats them. Changing one changes the order of results, so the ranking tests read them from here too.
 *
 * How a result is ordered (`src/features/ai-chat/ranking/rank.ts`): every candidate already meets every filter the
 * customer gave (the search applies them). Each gets a relevance from 0 to 100 from the parts below. The promotion tier
 * comes first (owner, 29 Nov 2026), then inside each tier the candidates at or above `AI_RANKING_STRONG_MATCH`, then
 * relevance, then the nearest, then the newest. So a promotion orders genuine matches only.
 */

/** The most candidates one search ranks: the most `search_properties()` and `live_project_list()` give in one read. */
export const AI_RANKING_CANDIDATE_LIMIT = 120;

/** A candidate with at least this relevance (0 to 100) is a strong match. */
export const AI_RANKING_STRONG_MATCH = 60;

/**
 * What the chat remembers about a buyer who agreed (ADR-249): a home or project of a kind they liked gets this many
 * relevance points more (out of 100), a little higher inside its promotion tier; one they said is not for them goes
 * after the others of its tier. Neither ever moves a candidate out of its tier (ADR-205 unchanged).
 */
export const AI_RANKING_LIKED_KIND_BONUS = 4;

/**
 * How much each part of the fit weighs. A part the customer said nothing about (no budget, no preference, no place)
 * scores full marks for everyone, so it changes no order.
 */
export const AI_RANKING_WEIGHTS = {
  /** The customer's preferences that the candidate meets: preferred localities, amenities, furnishing. */
  preferences: 40,
  /** How well the price uses the budget: well under it scores a little lower than close to it, never over it. */
  budget: 20,
  /** How close to the place asked for (place search only). */
  distance: 15,
  /** How recently it was listed. */
  freshness: 10,
  /** How complete the listing is (area, photos, price). */
  completeness: 15,
} as const;

/** A price at or above this share of the maximum budget gets full budget marks. */
export const AI_RANKING_BUDGET_FULL_SHARE = 0.75;

/** Listed within this many days: full freshness marks; marks then fall to the floor at `AI_RANKING_FRESH_FLOOR_DAYS`. */
export const AI_RANKING_FRESH_DAYS = 30;
export const AI_RANKING_FRESH_FLOOR_DAYS = 365;
/** The freshness marks of a listing at or past `AI_RANKING_FRESH_FLOOR_DAYS` old, as a share of full marks. */
export const AI_RANKING_FRESH_FLOOR = 0.3;

/**
 * The promotion tiers, best first (owner, 26 Nov 2026). A builder or project in several categories gets its best tier
 * once; tiers never add up. `none` is every other match. The Prime tag is not a tier: it never changes the order.
 */
export const AI_PROMOTION_TIERS = ["sponsored", "featured", "spotlight", "top", "none"] as const;
export type AiPromotionTier = (typeof AI_PROMOTION_TIERS)[number];

/**
 * The slightly-above-budget slot (owner, 26 Nov 2026, decision D4): at most one promoted project or home that misses
 * only the maximum budget, by at most this share, shown apart from the matches.
 */
export const AI_NEAR_MISS_OVER_BUDGET_SHARE = 0.1;

/**
 * The "budget" label of a project in the chat's home search (owner, 29 Nov 2026: a project is a home): the same amounts
 * the database gives a home its budget label by (`listing_label()`, 20261103120000): a total price up to 60 lakh, or a
 * monthly rent up to 20,000. Change both together.
 */
export const AI_BUDGET_LABEL_MAX = { sale: 6_000_000, rent: 20_000 } as const;

/**
 * Amenity words customers and listings write differently, each group meaning one thing. Words are compared in lower
 * case, word by word; a wanted amenity also matches a listed one that holds all its words ("security" matches "24x7
 * security", but "park" never matches "parking"), so only true synonyms belong here.
 */
export const AI_AMENITY_SYNONYMS: readonly (readonly string[])[] = [
  ["parking", "car park", "carpark", "car parking"],
  ["swimming pool", "pool"],
  ["play area", "children's play area", "children's park", "kids play area"],
  ["lift", "lifts", "elevator"],
  ["gym", "gymnasium", "fitness centre", "fitness center"],
  ["garden", "landscaped garden"],
  ["security guard", "security", "watchman"],
  ["power backup", "generator", "power back up"],
  ["gated community", "gated"],
];
