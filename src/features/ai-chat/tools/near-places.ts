/**
 * Homes and projects near several places at once (owner decisions, 28 Nov 2026, `AI_NEARBY_PLACES_PLAN.md` part C).
 * When the customer's words answer more than one place ("theatre", "Apollo Hospital"), the chat does not ask which
 * one: it searches near every one of them and shows, page by page, at most two homes or projects per place, the
 * nearest first, filling a page with the nearest left over when the places have too few. Each home or project counts
 * once, under the place it is nearest to. Pure, so the rules are tested without a database or a map.
 */

/** One place the words answered: its name (the map provider's text, untrusted) and its position. */
export interface NearPlace {
  readonly name: string;
  readonly lat: number;
  readonly lng: number;
}

/** The most places one search goes near: the map provider gives five suggestions or so. */
export const NEAR_PLACES_MAX = 5;

/** How many homes or projects one place may give a page (owner, 28 Nov 2026). */
export const NEAR_PLACE_PER_PAGE = 2;

const EARTH_RADIUS_KM = 6371.0088;

function radians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/** The distance between two points along the earth's surface, in kilometres (haversine). */
export function distanceKm(
  from: { readonly lat: number; readonly lng: number },
  to: { readonly lat: number; readonly lng: number },
): number {
  const latitude = radians(to.lat - from.lat);
  const longitude = radians(to.lng - from.lng);
  const half =
    Math.sin(latitude / 2) ** 2 +
    Math.cos(radians(from.lat)) * Math.cos(radians(to.lat)) * Math.sin(longitude / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(half)));
}

/** The place a point is nearest to, by its index in `places`, and how far it is; null when there is no place. */
export function nearestPlace(
  point: { readonly lat: number; readonly lng: number },
  places: readonly NearPlace[],
): { place: number; km: number } | null {
  let best: { place: number; km: number } | null = null;
  places.forEach((place, index) => {
    const km = distanceKm(point, place);
    if (best === null || km < best.km) best = { place: index, km };
  });
  return best;
}

/** One home or project to place on the pages: its key, the place it is nearest to and how far. */
export interface NearCandidate<Item> {
  readonly item: Item;
  readonly key: string;
  readonly place: number;
  readonly km: number;
}

function byDistance<Item>(first: NearCandidate<Item>, second: NearCandidate<Item>): number {
  return first.km - second.km || first.key.localeCompare(second.key);
}

/**
 * The order the candidates are shown in, one page after another. On each page: rounds in which every place, the
 * place with the nearest candidate first, gives its nearest candidate not shown yet, until each place gave
 * `perPlace`; then the page is filled with the nearest candidates left, from any place. A key seen twice counts once.
 */
export function orderNearPlaces<Item>(
  candidates: readonly NearCandidate<Item>[],
  pageSize: number,
  perPlace: number = NEAR_PLACE_PER_PAGE,
): NearCandidate<Item>[] {
  const seen = new Set<string>();
  let remaining = [...candidates].sort(byDistance).filter((candidate) => {
    if (seen.has(candidate.key)) return false;
    seen.add(candidate.key);
    return true;
  });
  const ordered: NearCandidate<Item>[] = [];
  while (remaining.length > 0) {
    const page: NearCandidate<Item>[] = [];
    const taken = new Set<string>();
    for (let round = 0; round < perPlace && page.length < pageSize; round += 1) {
      // The places in the order of their nearest candidate still free; `remaining` is sorted, so the first one met wins.
      const firstOfPlace = new Map<number, NearCandidate<Item>>();
      for (const candidate of remaining) {
        if (!taken.has(candidate.key) && !firstOfPlace.has(candidate.place)) {
          firstOfPlace.set(candidate.place, candidate);
        }
      }
      for (const candidate of firstOfPlace.values()) {
        if (page.length === pageSize) break;
        page.push(candidate);
        taken.add(candidate.key);
      }
    }
    for (const candidate of remaining) {
      if (page.length === pageSize) break;
      if (taken.has(candidate.key)) continue;
      page.push(candidate);
      taken.add(candidate.key);
    }
    ordered.push(...page);
    remaining = remaining.filter((candidate) => !taken.has(candidate.key));
  }
  return ordered;
}
