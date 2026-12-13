import "server-only";
import type { PropertyType } from "@/config/search-options";
import type { SearchParams, SearchResults } from "@/features/search";
import { compareFor } from "./zone-search";

/**
 * The homes of several kinds in one search (ADR-246): the home search takes one kind (`p_property_type`), so each kind is
 * read on its own, all together, with no database change. The homes are merged (a home has one kind, so none is
 * counted twice; a repeat is still dropped), sorted again as asked and cut to the read's size, as one read would give
 * them. When any read fails the whole read fails, as a single read would. With no kind, or one, it is the read itself.
 */
export async function readKinds(
  read: (params: SearchParams) => Promise<SearchResults>,
  params: SearchParams,
  kinds: readonly PropertyType[] | null,
): Promise<SearchResults> {
  const base: SearchParams = { ...params };
  delete base.propertyType;
  if (kinds === null) return read(base);
  const [only] = kinds;
  if (kinds.length === 1 && only !== undefined) return read({ ...base, propertyType: only });
  const reads = await Promise.all(kinds.map((propertyType) => read({ ...base, propertyType })));
  type Home = Extract<SearchResults, { status: "ok" }>["homes"][number];
  const seen = new Set<string>();
  const homes: Home[] = [];
  const readTimes: string[] = [];
  let total = 0;
  for (const result of reads) {
    if (result.status !== "ok") return { status: "failed" };
    total += result.total;
    readTimes.push(result.readAt);
    for (const home of result.homes) {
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
    total,
    // The oldest read, as the zone read gives it.
    readAt: readTimes.sort()[0] ?? new Date().toISOString(),
  };
}
