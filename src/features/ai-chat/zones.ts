import { CITY_ZONES } from "@/config/zones";
import { inZone, zoneIn, type Zone } from "@/lib/zone-match";

/**
 * The zones of a city as the AI chat reads them (ADR-224). Every caller goes through `getZones()`, so the list can
 * move from code (`src/config/zones.ts`) to a table the admin edits without changing the searches that use it. The
 * matching rules live in `src/lib/zone-match.ts`, shared with the projects page.
 */

export { inZone, zoneIn, type Zone };

/** Where the zones come from. The list in code now; a cached table read later. */
export async function getZones(): Promise<readonly Zone[]> {
  return CITY_ZONES;
}

/** The zone named by these words, read from wherever the zones are kept. */
export async function findZone(
  text: string | null | undefined,
  cityKey: string | null | undefined,
): Promise<Zone | null> {
  return zoneIn(await getZones(), text, cityKey);
}
