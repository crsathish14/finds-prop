/**
 * Where each project stands in the scene (ADR-234, plan section 2.1). A latitude and longitude become metres from the
 * middle of the city's projects; distances are squeezed so a whole city fits a phone screen, with the middle spread
 * a little more than the edges so busy areas do not pile up; sites that would overlap are nudged apart. Pure and
 * deterministic: the same projects always land in the same places.
 */

export type LatLng = { latitude: number; longitude: number };
export type ScenePoint = { east: number; south: number };

/** Metres in one degree of latitude, and of longitude at the equator. */
const METRES_PER_DEGREE_LATITUDE = 110_574;
const METRES_PER_DEGREE_LONGITUDE = 111_320;

/** The middle of a set of points (their mean); a fallback when there are none. */
export function middleOf(points: readonly LatLng[], fallback: LatLng): LatLng {
  if (points.length === 0) return fallback;
  let latitude = 0;
  let longitude = 0;
  for (const point of points) {
    latitude += point.latitude;
    longitude += point.longitude;
  }
  return { latitude: latitude / points.length, longitude: longitude / points.length };
}

/** Real metres east (x) and south (z) of the middle: north is away from the city view's camera. */
export function metresFrom(middle: LatLng, point: LatLng): ScenePoint {
  const cosine = Math.cos((middle.latitude * Math.PI) / 180);
  return {
    east: (point.longitude - middle.longitude) * METRES_PER_DEGREE_LONGITUDE * cosine,
    south: -(point.latitude - middle.latitude) * METRES_PER_DEGREE_LATITUDE,
  };
}

export type Squeeze = {
  /** Real metres at which the squeeze starts to bite: nearer than this stays nearly true to scale. */
  knee: number;
  /** Scene metres for every "knee" of real distance near the middle. */
  scale: number;
};

/**
 * The default squeeze: about 1 scene metre for 14 real metres near the middle, bending so that 20 km out lands
 * about 400 m from the middle (Chennai's 37 km spread fits a phone in the city view).
 */
export const CITY_SQUEEZE: Squeeze = { knee: 2_500, scale: 180 };

/** Squeezes a real distance: nearly straight near the middle, flattening further out (a log curve). */
export function squeezeDistance(metres: number, squeeze: Squeeze = CITY_SQUEEZE): number {
  return squeeze.scale * Math.log1p(metres / squeeze.knee);
}

/** A real offset from the middle, squeezed along its own direction. */
export function squeezePoint(point: ScenePoint, squeeze: Squeeze = CITY_SQUEEZE): ScenePoint {
  const distance = Math.hypot(point.east, point.south);
  if (distance === 0) return { east: 0, south: 0 };
  const factor = squeezeDistance(distance, squeeze) / distance;
  return { east: point.east * factor, south: point.south * factor };
}

/** Scene place of a latitude and longitude around a middle. */
export function placeOf(
  middle: LatLng,
  point: LatLng,
  squeeze: Squeeze = CITY_SQUEEZE,
): ScenePoint {
  return squeezePoint(metresFrom(middle, point), squeeze);
}

export type Site = ScenePoint & { id: string; radius: number };

/**
 * Pushes overlapping sites apart until none overlap (or the rounds run out), keeping `gap` metres between them.
 * Each round moves both sites of an overlapping pair half the overlap along the line between them; two sites in the
 * very same place are split along a direction taken from their order, so the answer is always the same.
 */
export function nudgeApart<Item extends Site>(
  sites: readonly Item[],
  gap = 6,
  rounds = 80,
): Item[] {
  const placed = sites.map((site) => ({ ...site }));
  for (let round = 0; round < rounds; round += 1) {
    let moved = false;
    for (let first = 0; first < placed.length; first += 1) {
      for (let second = first + 1; second < placed.length; second += 1) {
        const one = placed[first];
        const other = placed[second];
        if (!one || !other) continue;
        let dx = other.east - one.east;
        let dz = other.south - one.south;
        let distance = Math.hypot(dx, dz);
        const wanted = one.radius + other.radius + gap;
        if (distance >= wanted) continue;
        if (distance < 1e-6) {
          const angle = ((first * 7 + second * 13) % 360) * (Math.PI / 180);
          dx = Math.cos(angle);
          dz = Math.sin(angle);
          distance = 1;
        }
        const push = (wanted - Math.min(distance, wanted)) / 2 + 0.01;
        const unitX = dx / distance;
        const unitZ = dz / distance;
        one.east -= unitX * push;
        one.south -= unitZ * push;
        other.east += unitX * push;
        other.south += unitZ * push;
        moved = true;
      }
    }
    if (!moved) break;
  }
  return placed;
}

/** The smallest box around the sites, with their radii. */
export function boundsOf(sites: readonly Site[]): {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
} {
  if (sites.length === 0) return { minX: -100, maxX: 100, minZ: -100, maxZ: 100 };
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const site of sites) {
    minX = Math.min(minX, site.east - site.radius);
    maxX = Math.max(maxX, site.east + site.radius);
    minZ = Math.min(minZ, site.south - site.radius);
    maxZ = Math.max(maxZ, site.south + site.radius);
  }
  return { minX, maxX, minZ, maxZ };
}
