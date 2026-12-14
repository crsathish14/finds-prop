import "server-only";
import { getSearchResults, type SearchParams, type SearchResults } from "@/features/search";
import { localityKey } from "../localities";
import { findZone, inZone, type Zone } from "../zones";

/**
 * The AI chat's read of homes (ADR-224): the results page's own search, except that a zone of a city given as the
 * locality ("South Chennai", or put in the city by mistake) reads every area of the zone. The search takes one
 * locality and a keyword of at most 120 characters, so the areas are written as keywords joined by "or" ("adyar or
 * guindy or ...") in as few reads as fit, run together; the homes are merged, kept only when their own locality is
 * one of the zone's areas (a keyword also reads the title), and sorted again as asked. No database change.
 */

/** The longest keyword `search_properties()` accepts. */
const KEYWORD_MAX_CHARACTERS = 120;

type ReadOptions = { guest?: boolean; city?: string };

/** The areas of a zone as keyword texts of at most 120 characters each: `adyar or "besant nagar" or ...`. */
export function zoneKeywords(zone: Zone): string[] {
  const terms = zone.areas
    .map((area) => localityKey(area))
    .filter((key) => key !== "")
    .map((key) => (key.includes(" ") ? `"${key}"` : key));
  const chunks: string[] = [];
  let current = "";
  for (const term of terms) {
    const next = current === "" ? term : `${current} or ${term}`;
    if (next.length > KEYWORD_MAX_CHARACTERS && current !== "") {
      chunks.push(current);
      current = term;
    } else {
      current = next;
    }
  }
  if (current !== "") chunks.push(current);
  return chunks;
}

type Home = Extract<SearchResults, { status: "ok" }>["homes"][number];

/**
 * The order of the page's sorts, the short id breaking ties as the search does; also used to merge the reads of
 * several kinds (`kind-reads.ts`), which may be near a place (nearest first).
 */
export function compareFor(sort: SearchParams["sort"]): (left: Home, right: Home) => number {
  const byId = (left: Home, right: Home) =>
    left.short_id < right.short_id ? -1 : left.short_id > right.short_id ? 1 : 0;
  const nullsLast = (left: number | null, right: number | null, descending: boolean) => {
    if (left === null || right === null) return left === right ? 0 : left === null ? 1 : -1;
    return descending ? right - left : left - right;
  };
  return (left, right) => {
    let difference = 0;
    if (sort === "price_asc") difference = left.price - right.price;
    else if (sort === "price_desc") difference = right.price - left.price;
    else if (sort === "area_desc") difference = nullsLast(left.area_sqft, right.area_sqft, true);
    else if (sort === "distance") {
      difference = nullsLast(left.distance_km ?? null, right.distance_km ?? null, false);
    } else {
      const time = (home: Home) =>
        home.published_at === null ? null : Date.parse(home.published_at);
      difference = nullsLast(time(left), time(right), true);
    }
    return difference === 0 ? byId(left, right) : difference;
  };
}

/** The homes of a zone for these filters, read and merged as described above. */
async function readZone(
  params: SearchParams,
  options: ReadOptions,
  zone: Zone,
): Promise<SearchResults> {
  const base: SearchParams = { ...params };
  delete base.locality;
  // A keyword of the customer's own stays: one read with it, kept to the zone's areas afterwards.
  const keywords = base.keyword === undefined ? zoneKeywords(zone) : [base.keyword];
  const reads = await Promise.all(
    keywords.map((keyword) => getSearchResults({ ...base, keyword }, options)),
  );
  if (reads.some((read) => read.status === "failed")) return { status: "failed" };
  const seen = new Set<string>();
  const homes: Home[] = [];
  let total = 0;
  const readTimes: string[] = [];
  for (const read of reads) {
    if (read.status !== "ok") continue;
    const kept = read.homes.filter((home) => inZone(zone, home.locality));
    // The homes the search counted but that lie outside the zone (a title that names an area) do not count.
    total += Math.max(kept.length, read.total - (read.homes.length - kept.length));
    readTimes.push(read.readAt);
    for (const home of kept) {
      if (seen.has(home.short_id)) {
        total -= 1;
        continue;
      }
      seen.add(home.short_id);
      homes.push(home);
    }
  }
  homes.sort(compareFor(params.sort));
  return {
    status: "ok",
    homes: homes.slice(0, params.show),
    total: Math.max(total, homes.length),
    // The oldest read, for the model's own use (`asOf`, never written in an answer).
    readAt: readTimes.sort()[0] ?? new Date().toISOString(),
  };
}

/**
 * The zone a home search names: its locality, or a city that is a zone's name. Null for an ordinary search, which
 * then reads exactly as before.
 */
export async function zoneOfSearch(
  locality: string | null | undefined,
  city: string | null | undefined,
): Promise<Zone | null> {
  return (await findZone(locality, city)) ?? (locality ? null : await findZone(city, null));
}

/** The chat's read of homes: a zone reads its areas; anything else is the results page's own read, unchanged. */
export async function readHomes(
  params: SearchParams,
  options: ReadOptions = {},
): Promise<SearchResults> {
  const zone = await zoneOfSearch(params.locality, options.city);
  if (zone === null) return getSearchResults(params, options);
  return readZone(params, { ...options, city: zone.city }, zone);
}
