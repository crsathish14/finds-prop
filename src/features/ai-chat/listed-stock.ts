import { z } from "zod";
import { PROPERTY_TYPES, type PropertyType } from "@/config/search-options";
import { TAMIL_NADU_DISTRICTS } from "@/lib/tamil-nadu-districts";
import { localityKey } from "./localities";
import { kindsOf } from "./tools/property-kinds";
import { cleanThirdPartyLine } from "./tools/untrusted";
import { inZone, type Zone } from "./zones";

/**
 * What this message's searches found listed (ADR-175 amendment of 13 Dec 2026, AI first-time buyer plan step 1): the
 * areas and kinds of property that really have homes or projects, with counts, taken by code from the results of
 * `search_properties`, `search_projects` and `list_localities`. The reply buttons are written from it, and a button that
 * names an area or a kind that is not in it is dropped (`namesOnlyListed`), so a button never offers a search with
 * nothing behind it ("plots in Tambaram" after plots in Nungambakkam found none). Facts only: no words a customer reads,
 * no reads of its own. Area and city names are what owners and builders typed: they are cleaned as third-party text.
 */

/** The most places and kinds kept: enough for the buttons, small enough for the extra call. */
export const LISTED_ENTRIES_MAX = 15;
/** The most searches remembered for the "what was searched" lines. */
const LISTED_SEARCHES_MAX = 4;
/** The most bedroom or status counts kept. */
const LISTED_COUNTS_MAX = 6;

/** One area (or city) and the kinds of property listed there, with how many. */
export interface ListedEntry {
  /** The locality, zone or place, as listed or as searched; null when only the city is known. */
  readonly area: string | null;
  readonly city: string | null;
  /** The kinds the listings are (one of them); empty when the search did not say. */
  readonly kinds: readonly PropertyType[];
  readonly count: number;
}

/** One search of this message: what it asked for and how many matched. */
export interface ListedSearch {
  readonly what: "homes" | "projects";
  readonly area: string | null;
  readonly city: string | null;
  /** The kinds asked for, or null for any. */
  readonly kinds: readonly PropertyType[] | null;
  readonly total: number;
}

export interface ListedStock {
  /** Whether a home or project search gave a result this message. Without one, the buttons are checked as before. */
  readonly searched: boolean;
  readonly searches: readonly ListedSearch[];
  /** Busiest first, at most `LISTED_ENTRIES_MAX`. */
  readonly entries: readonly ListedEntry[];
  /** How many matches offer each bedroom count (the search's split, or the nearest other count it fell back to). */
  readonly bedrooms: readonly { readonly bhk: number; readonly count: number }[];
  /** How many matching projects are in each status. */
  readonly statuses: readonly { readonly status: string; readonly count: number }[];
}

export const NOTHING_LISTED: ListedStock = {
  searched: false,
  searches: [],
  entries: [],
  bedrooms: [],
  statuses: [],
};

// The parts of the tools' inputs and results read here. Anything that does not fit is skipped, never thrown.
const text = z.string().nullable().catch(null);
const kindList = z.array(z.enum(PROPERTY_TYPES)).nullable().catch(null);
const searchInput = z.object({
  locality: text.optional(),
  city: text.optional(),
  place: text.optional(),
  propertyTypes: kindList.optional(),
});
const homeCard = z.object({
  propertyType: z.enum(PROPERTY_TYPES).nullable().catch(null),
  untrustedText: z.object({ locality: text.optional(), city: text.optional() }),
});
const projectCard = z.object({ untrustedText: z.object({ locality: text.optional() }) });
const narrow = z
  .object({
    areas: z.array(z.object({ count: z.number(), untrustedText: z.object({ name: z.string() }) })),
    bedrooms: z.array(z.object({ bhk: z.number(), count: z.number() })),
    statuses: z.array(z.object({ status: z.string(), count: z.number() })),
  })
  .nullable()
  .catch(null);
const searchOutput = z.object({
  total: z.number(),
  homes: z.array(homeCard).catch([]).optional(),
  projects: z.array(projectCard).catch([]).optional(),
  widened: z.object({}).nullable().catch(null).optional(),
  alternative: z
    .object({ bhk: z.number(), total: z.number(), homes: z.array(homeCard).catch([]) })
    .nullable()
    .catch(null)
    .optional(),
  priceRange: z.object({ homesThere: z.number() }).nullable().catch(null).optional(),
  narrowBy: narrow.optional(),
  slightlyAboveBudget: z.unknown().optional(),
  // A search that found nothing (ADR-216 amendment of 13 Dec 2026): real areas nearby, and other kinds in the area asked.
  nearbyAreas: z
    .array(
      z.object({
        count: z.number(),
        propertyTypes: kindList,
        untrustedText: z.object({ name: z.string() }),
      }),
    )
    .catch([])
    .optional(),
  otherKinds: z
    .array(z.object({ propertyType: z.enum(PROPERTY_TYPES), count: z.number() }))
    .catch([])
    .optional(),
});
const localitiesOutput = z.object({
  localities: z.array(
    z.object({
      homes: z.number(),
      projects: z.number(),
      untrustedText: z.object({ name: z.string() }),
    }),
  ),
});

/** A name as it may be shown: cleaned third-party text, or null when nothing is left. */
function nameOf(value: string | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  const line = cleanThirdPartyLine(value, 60);
  return line === "" ? null : line;
}

function entryKey(area: string | null, city: string | null, kinds: readonly PropertyType[]) {
  return `${localityKey(area ?? "")}|${localityKey(city ?? "")}|${[...kinds].sort().join(",")}`;
}

/** Collects the facts while the message's tools run; `stock()` gives what was found. */
export function createListedStock(chosenCity?: string) {
  let searched = false;
  const searches: ListedSearch[] = [];
  // Cards are counted one by one; totals and splits say how many in all, so the larger of the two is kept.
  const cardCounts = new Map<string, { entry: Omit<ListedEntry, "count">; count: number }>();
  const totalCounts = new Map<string, { entry: Omit<ListedEntry, "count">; count: number }>();
  const bedrooms = new Map<number, number>();
  const statuses = new Map<string, number>();

  const add = (
    into: typeof cardCounts,
    area: string | null,
    city: string | null,
    kinds: readonly PropertyType[],
    count: number,
  ) => {
    if (count <= 0) return;
    const key = entryKey(area, city, kinds);
    const before = into.get(key)?.count ?? 0;
    const after = into === cardCounts ? before + count : Math.max(before, count);
    into.set(key, { entry: { area, city, kinds }, count: after });
  };
  const addCard = (card: z.infer<typeof homeCard>) => {
    const area = nameOf(card.untrustedText.locality);
    const city = nameOf(card.untrustedText.city);
    if (area === null && city === null) return;
    add(cardCounts, area, city, card.propertyType === null ? [] : [card.propertyType], 1);
  };
  const addCounts = <Key>(into: Map<Key, number>, key: Key, count: number) => {
    into.set(key, Math.max(into.get(key) ?? 0, count));
  };

  function addSearch(tool: string, input: unknown, output: unknown): void {
    const asked = searchInput.safeParse(input);
    const result = searchOutput.safeParse(output);
    if (!asked.success || !result.success) return;
    searched = true;
    const kinds = kindsOf(asked.data.propertyTypes ?? null);
    const told = kinds ?? [];
    const area = nameOf(asked.data.locality) ?? nameOf(asked.data.place);
    const city = nameOf(asked.data.city) ?? nameOf(chosenCity);
    const what = tool === "search_projects" ? "projects" : "homes";
    const found = result.data;
    // A widened search found its homes around the area, not in it: only its cards say where, and none matched there.
    const inArea = found.widened === null || found.widened === undefined;
    if (searches.length < LISTED_SEARCHES_MAX) {
      searches.push({ what, area, city, kinds, total: inArea ? found.total : 0 });
    }
    if (inArea) add(totalCounts, area, city, told, found.total);
    if (inArea && found.priceRange != null) {
      add(totalCounts, area, city, told, found.priceRange.homesThere);
    }
    for (const home of found.homes ?? []) addCard(home);
    for (const project of found.projects ?? []) {
      add(cardCounts, nameOf(project.untrustedText.locality), city, told, 1);
    }
    // The one listing slightly above the budget is real stock too: a home on the home search, a project otherwise.
    if (what === "homes") {
      const above = homeCard.safeParse(found.slightlyAboveBudget);
      if (above.success) addCard(above.data);
    } else {
      const above = projectCard.safeParse(found.slightlyAboveBudget);
      if (above.success) add(cardCounts, nameOf(above.data.untrustedText.locality), city, told, 1);
    }
    if (found.alternative != null) {
      for (const home of found.alternative.homes) addCard(home);
      addCounts(bedrooms, found.alternative.bhk, found.alternative.total);
    }
    for (const split of found.narrowBy?.areas ?? []) {
      add(totalCounts, nameOf(split.untrustedText.name), city, told, split.count);
    }
    // The nearby areas have what was asked; the other kinds are in the area asked, even when its search was widened.
    for (const near of found.nearbyAreas ?? []) {
      const there = kindsOf(near.propertyTypes) ?? told;
      add(totalCounts, nameOf(near.untrustedText.name), city, there, near.count);
    }
    for (const other of found.otherKinds ?? []) {
      add(totalCounts, area, city, [other.propertyType], other.count);
    }
    for (const split of found.narrowBy?.bedrooms ?? []) addCounts(bedrooms, split.bhk, split.count);
    for (const split of found.narrowBy?.statuses ?? []) {
      addCounts(statuses, split.status, split.count);
    }
  }

  return {
    /** Reads one tool result that came back with data: the searches and the localities list; others are skipped. */
    add(tool: string, input: unknown, output: unknown): void {
      if (tool === "search_properties" || tool === "search_projects") {
        addSearch(tool, input, output);
      } else if (tool === "list_localities") {
        const result = localitiesOutput.safeParse(output);
        if (!result.success) return;
        for (const locality of result.data.localities) {
          const count = locality.homes + locality.projects;
          add(totalCounts, nameOf(locality.untrustedText.name), null, [], count);
        }
      }
    },
    stock(): ListedStock {
      const merged = new Map<string, ListedEntry>();
      for (const source of [totalCounts, cardCounts]) {
        for (const [key, { entry, count }] of source) {
          merged.set(key, { ...entry, count: Math.max(merged.get(key)?.count ?? 0, count) });
        }
      }
      return {
        searched,
        searches,
        entries: [...merged.values()]
          .sort((first, second) => second.count - first.count)
          .slice(0, LISTED_ENTRIES_MAX),
        bedrooms: [...bedrooms]
          .sort(([first], [second]) => first - second)
          .slice(0, LISTED_COUNTS_MAX)
          .map(([bhk, count]) => ({ bhk, count })),
        statuses: [...statuses]
          .sort(([, first], [, second]) => second - first)
          .slice(0, LISTED_COUNTS_MAX)
          .map(([status, count]) => ({ status, count })),
      };
    },
  };
}

/** A place and kinds as one line: "plot in Velachery, Chennai". */
function placeLine(
  kinds: readonly PropertyType[] | null,
  area: string | null,
  city: string | null,
): string {
  const kind = kinds === null || kinds.length === 0 ? "any kind" : kinds.join(" or ");
  const where = [area, city].filter((part): part is string => part !== null).join(", ");
  return where === "" ? kind : `${kind} in ${where}`;
}

/**
 * The facts as the reply-button call reads them ("What is listed"), or null when no search ran. Data for the model,
 * never shown to a customer.
 */
export function listedText(stock: ListedStock): string | null {
  if (!stock.searched) return null;
  const lines = stock.searches.map(
    (search) =>
      `Searched ${search.what}: ${placeLine(search.kinds, search.area, search.city)}: ${search.total} matched.`,
  );
  if (stock.entries.length === 0) lines.push("Listed: nothing.");
  else {
    lines.push("Listed (kind, area: how many):");
    for (const entry of stock.entries) {
      lines.push(`- ${placeLine(entry.kinds, entry.area, entry.city)}: ${entry.count}`);
    }
  }
  if (stock.bedrooms.length > 0) {
    lines.push(
      `Bedrooms: ${stock.bedrooms.map((split) => `${split.bhk} BHK ${split.count}`).join("; ")}`,
    );
  }
  if (stock.statuses.length > 0) {
    lines.push(
      `Project status: ${stock.statuses.map((split) => `${split.status} ${split.count}`).join("; ")}`,
    );
  }
  return lines.join("\n");
}

/**
 * The words that name a kind of property, the builders' words included (ADR-246: a flat is an apartment, vacant land a
 * plot, an office or a co-working space commercial). Matched as whole words on `localityKey` text.
 */
const KIND_WORDS: Readonly<Record<PropertyType, readonly string[]>> = {
  apartment: ["apartment", "apartments", "flat", "flats"],
  plot: ["plot", "plots", "land", "lands"],
  villa: ["villa", "villas"],
  house: ["house", "houses"],
  commercial: ["commercial", "office", "offices", "co working", "coworking"],
};

/**
 * The words of a general question (what to check, how it works) that does not ask for listings: it starts like a
 * question or ends with a question mark, and none of the `LISTING_ASK` words is in it.
 */
const QUESTION_STARTS = new Set([
  "what",
  "how",
  "why",
  "when",
  "which",
  "who",
  "should",
  "is",
  "are",
  "can",
  "could",
  "do",
  "does",
  "will",
  "would",
  "tell",
  "explain",
]);
/** Words and phrases that ask to see or find listings ("show me plots", "any plots under 40 lakh?", "do you have"). */
const LISTING_ASK = [
  "show",
  "find",
  "search",
  "list",
  "listed",
  "listing",
  "listings",
  "available",
  "any",
  "see",
  "look",
  "looking",
  "browse",
  "options",
  "do you have",
  "have you got",
  "is there",
  "are there",
  "under",
  "below",
  "within",
  "budget",
  "lakh",
  "lakhs",
  "crore",
  "crores",
  "bhk",
];

/**
 * Whether a button asks for listings, rather than a general real-estate question ("What should I check before buying a
 * plot?", owner, 13 Dec 2026, AI first-time buyer plan step 2): a question is not a search. Anything that is not
 * plainly such a question counts as asking, so a bare "Plots under 40 L" is still checked.
 */
export function asksForListings(words: string): boolean {
  const key = localityKey(words);
  const padded = ` ${key} `;
  const [first = ""] = key.split(" ");
  const question = words.trim().endsWith("?") || QUESTION_STARTS.has(first);
  return !question || LISTING_ASK.some((ask) => padded.includes(` ${ask} `));
}

/** Zone names that are only a direction ("South"): not a place on their own in a button. */
const DIRECTION_ONLY = new Set(["south", "north", "east", "west", "central"]);

/** The kinds a text names. */
export function kindsNamed(words: string): PropertyType[] {
  const padded = ` ${localityKey(words)} `;
  return PROPERTY_TYPES.filter((kind) =>
    KIND_WORDS[kind].some((word) => padded.includes(` ${word} `)),
  );
}

/** Every place name a button could name: the districts, the zones and their areas, and what the searches named. */
function knownPlaces(stock: ListedStock, zones: readonly Zone[]): Set<string> {
  const names = new Set<string>();
  const put = (name: string | null) => {
    const key = localityKey(name ?? "");
    if (key !== "" && !DIRECTION_ONLY.has(key)) names.add(key);
  };
  for (const district of TAMIL_NADU_DISTRICTS) put(district);
  for (const zone of zones) {
    put(zone.city);
    for (const name of [zone.name, ...zone.aliases, ...zone.areas]) put(name);
  }
  for (const search of stock.searches) {
    put(search.area);
    put(search.city);
  }
  for (const entry of stock.entries) {
    put(entry.area);
    put(entry.city);
  }
  return names;
}

/** The known places a text names, a longer name winning over one inside it ("Anna Nagar East", not "Anna Nagar"). */
export function placesNamed(words: string, stock: ListedStock, zones: readonly Zone[]): string[] {
  const padded = ` ${localityKey(words)} `;
  const spans: { key: string; start: number; end: number }[] = [];
  for (const key of knownPlaces(stock, zones)) {
    for (let at = padded.indexOf(` ${key} `); at !== -1; at = padded.indexOf(` ${key} `, at + 1)) {
      spans.push({ key, start: at, end: at + key.length + 2 });
    }
  }
  const kept = spans.filter(
    (span) =>
      !spans.some(
        (other) =>
          other !== span &&
          other.start <= span.start &&
          other.end >= span.end &&
          other.end - other.start > span.end - span.start,
      ),
  );
  return [...new Set(kept.map((span) => span.key))];
}

/** Whether a whole name holds the place's words (`Anna Nagar East` holds `Anna Nagar`). */
function holds(name: string | null, place: string): boolean {
  const key = localityKey(name ?? "");
  return key !== "" && ` ${key} `.includes(` ${place} `);
}

/** Whether an entry lies in the place a button names: its area or city, or a zone its area is in. */
function entryIn(entry: ListedEntry, place: string, zones: readonly Zone[]): boolean {
  if (holds(entry.area, place) || holds(entry.city, place)) return true;
  return zones.some(
    (zone) =>
      [zone.name, ...zone.aliases].some((name) => localityKey(name) === place) &&
      inZone(zone, entry.area),
  );
}

/**
 * Whether a button names only places and kinds that are listed (the fact check of `checkSuggestions`). A button that
 * names no place and no kind (a question, an EMI, a detail of a home) is always fine, and so is every button when no
 * search ran. So is a general question that names a kind but no place and asks for no listings (`asksForListings`).
 * Otherwise each place it names must have a listing of a kind it names (any kind when it names none), and each kind it
 * names must be listed in a place it names (anywhere when it names none).
 */
export function namesOnlyListed(
  words: string,
  stock: ListedStock,
  zones: readonly Zone[],
): boolean {
  if (!stock.searched) return true;
  const places = placesNamed(words, stock, zones);
  const kinds = kindsNamed(words);
  if (places.length === 0 && kinds.length === 0) return true;
  // A question about a kind is not a search: the check is for buttons that ask for listings or name a place.
  if (places.length === 0 && !asksForListings(words)) return true;
  const kindFits = (entry: ListedEntry) =>
    kinds.length === 0 || entry.kinds.some((kind) => kinds.includes(kind));
  const placeFits = (entry: ListedEntry) =>
    places.length === 0 || places.some((place) => entryIn(entry, place, zones));
  return (
    places.every((place) =>
      stock.entries.some((entry) => entryIn(entry, place, zones) && kindFits(entry)),
    ) &&
    kinds.every((kind) =>
      stock.entries.some((entry) => entry.kinds.includes(kind) && placeFits(entry)),
    )
  );
}
