import type { ZoneDefinition } from "@/config/zones";
import { localityKey } from "@/lib/locality-key";

/**
 * Zone matching (ADR-224), shared by the AI chat and the projects page: which zone a name means, and whether a locality
 * lies in a zone. Pure; where the zones come from is the caller's business.
 */

export type Zone = ZoneDefinition;

/** Words that name only a direction: a zone named by one alone needs its city to be known. */
const DIRECTION_ONLY = new Set(["south", "north", "east", "west", "central"]);

/** A name with no spaces and the city's own name taken out ("South Chennai" and "southchennai" → "south"). */
function withoutCity(text: string, city: string): string {
  return localityKey(text).replaceAll(" ", "").replaceAll(city, "");
}

/**
 * The zone a customer's words name, or null. The words may carry the city's name in any order ("South Chennai",
 * "Chennai South"); a direction alone ("south") counts only when the city is known: named in the words or given as
 * `cityKey` (the city searched). A city key that is itself a zone's name ("southchennai", when the model put the
 * zone in the city field) is read the same way.
 */
export function zoneIn(
  zones: readonly Zone[],
  text: string | null | undefined,
  cityKey: string | null | undefined,
): Zone | null {
  const typed = text?.trim() ?? "";
  if (typed === "") return null;
  const compact = localityKey(typed).replaceAll(" ", "");
  for (const zone of zones) {
    if (cityKey !== null && cityKey !== undefined && cityKey !== zone.city) {
      // Another city was asked for: this zone is not it, unless the words name its own city.
      if (!compact.includes(zone.city)) continue;
    }
    const wanted = withoutCity(typed, zone.city);
    if (wanted === "") continue;
    const cityKnown = compact.includes(zone.city) || cityKey === zone.city;
    for (const name of [zone.name, ...zone.aliases]) {
      const own = withoutCity(name, zone.city);
      if (own === "" || own !== wanted) continue;
      if (DIRECTION_ONLY.has(own) && !cityKnown) continue;
      return zone;
    }
  }
  return null;
}

/**
 * Whether a listing's locality lies in the zone: it holds one of the zone's areas as whole words ("Anna Nagar East"
 * is in Anna Nagar; "Ashok Nagar" is not in "K Nagar").
 */
export function inZone(zone: Zone, locality: string | null | undefined): boolean {
  const have = ` ${localityKey(locality ?? "")} `;
  if (have.trim() === "") return false;
  return zone.areas.some((area) => {
    const key = localityKey(area);
    return key !== "" && have.includes(` ${key} `);
  });
}
