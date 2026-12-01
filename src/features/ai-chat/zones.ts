import { CITY_ZONES, type ZoneDefinition } from "@/config/zones";
import { localityKey } from "./localities";

/**
 * The zones of a city as the AI chat reads them (ADR-224). Every caller goes through `getZones()`, so the list can
 * move from code (`src/config/zones.ts`) to a table the admin edits without changing the searches that use it.
 */

export type Zone = ZoneDefinition;

/** Where the zones come from. The list in code now; a cached table read later. */
export async function getZones(): Promise<readonly Zone[]> {
  return CITY_ZONES;
}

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

/** The zone named by these words, read from wherever the zones are kept. */
export async function findZone(
  text: string | null | undefined,
  cityKey: string | null | undefined,
): Promise<Zone | null> {
  return zoneIn(await getZones(), text, cityKey);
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
