import { z } from "zod";
import { AI_NARROW_ABOVE, AI_NARROW_AREAS_MAX } from "@/config/ai";
import { countLocalities } from "./localities";
import { cleanThirdPartyLine } from "./tools/untrusted";

/**
 * Narrowing a big result (owner, 29 Nov 2026, AI upgrade piece A): when more than `AI_NARROW_ABOVE` homes or projects
 * match, the search result says how the matches split by area, by bedrooms and (projects) by status, counted by code,
 * so the assistant can ask one specific question ("Most are in Porur, OMR and Tambaram: which area suits you?") and the
 * chat can show the areas as reply buttons. Only the parts the customer has not already chosen are given: no areas
 * when a locality was searched, no bedrooms when a BHK was. Pure: no reads, no words.
 *
 * The area names come from what owners and developers typed, so they are given under `untrustedText` to the model, and
 * a name is offered as a button only when it reads as a plain place name (letters, digits, spaces and . ' - only).
 */

/** One match, as the counting needs it. */
export interface NarrowItem {
  readonly locality: string | null;
  /** The bedroom counts it offers (one for a home, the sizes on offer for a project). */
  readonly bhks: readonly number[];
  /** A project's status (new_launch, under_construction, ready_to_move), or null. */
  readonly status?: string | null;
}

/** What the customer already chose, so it is not asked again. */
export interface NarrowChosen {
  readonly locality: boolean;
  readonly bhk: boolean;
  readonly status: boolean;
}

/** The longest area name offered as a button (a reply button holds at most 80 characters). */
const AREA_BUTTON_MAX_CHARACTERS = 40;
/** A plain place name: letters, marks (Tamil vowel signs), digits, spaces and . ' - only. */
const PLAIN_PLACE = /^[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N} .'-]*$/u;

export const narrowByShape = z
  .object({
    /** The busiest areas among the matches, busiest first, at most three. */
    areas: z
      .array(
        z.object({
          count: z.number().int().nonnegative(),
          untrustedText: z.object({ name: z.string() }),
        }),
      )
      .max(AI_NARROW_AREAS_MAX),
    /** How many matches offer each bedroom count, smallest first. */
    bedrooms: z.array(
      z.object({ bhk: z.number().int().positive(), count: z.number().int().nonnegative() }),
    ),
    /** How many matching projects are in each status, busiest first (projects only). */
    statuses: z.array(z.object({ status: z.string(), count: z.number().int().nonnegative() })),
  })
  .nullable()
  .describe(
    `Set only when more than ${AI_NARROW_ABOVE} match: how the matches split by area, bedrooms and status, counted by code, for one short question that narrows the search.`,
  );
export type NarrowBy = z.infer<typeof narrowByShape>;

/** Whether an area name may be shown as a reply button. */
export function isButtonArea(name: string): boolean {
  return name.length > 0 && name.length <= AREA_BUTTON_MAX_CHARACTERS && PLAIN_PLACE.test(name);
}

/**
 * How the matches split, or null when there are not more than `AI_NARROW_ABOVE` of them (`total` counts every match,
 * `items` are the ones read, which may be fewer).
 */
export function narrowBy(
  total: number,
  items: readonly NarrowItem[],
  chosen: NarrowChosen,
): NarrowBy {
  if (total <= AI_NARROW_ABOVE || items.length === 0) return null;
  const areas = chosen.locality
    ? []
    : countLocalities(
        items.flatMap((item) => (item.locality === null ? [] : [item.locality])),
        [],
      )
        .map((area) => ({ count: area.homes, name: cleanThirdPartyLine(area.name) }))
        .filter((area) => area.name !== "")
        .slice(0, AI_NARROW_AREAS_MAX)
        .map((area) => ({ count: area.count, untrustedText: { name: area.name } }));
  const bedrooms = chosen.bhk ? [] : tally(items.flatMap((item) => [...new Set(item.bhks)]));
  const statuses = chosen.status
    ? []
    : tally(items.flatMap((item) => (item.status == null ? [] : [item.status])));
  return {
    areas,
    bedrooms: [...bedrooms]
      .sort(([first], [second]) => first - second)
      .map(([bhk, count]) => ({ bhk, count })),
    statuses: [...statuses]
      .sort(([, first], [, second]) => second - first)
      .map(([status, count]) => ({ status, count })),
  };
}

function tally<Key>(values: readonly Key[]): Map<Key, number> {
  const counts = new Map<Key, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return counts;
}

/** The area names of a result that may be reply buttons, in its order. */
export function buttonAreas(narrow: NarrowBy): string[] {
  if (narrow === null) return [];
  return narrow.areas.map((area) => area.untrustedText.name).filter(isButtonArea);
}
