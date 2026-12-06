import { CITY_GROUNDS } from "./plan/cities";
import { SAMPLE_PROJECTS } from "./sample";
import type { ExploreCityKey, ExploreProject } from "./types";

/**
 * The made-up city a guest sees behind the sign-in (ADR-235, D1 with ADR-171): the city's own hand-drawn ground with
 * fictional buildings standing around its middle, no names and no tags (and only the samples' made-up amenities). Like the login wall's blurred cards, it reads
 * nothing from the database, so no real project, builder or place can reach a guest through it. After the code, the
 * page refreshes in place and draws the real city.
 */

/** Where each copy of the fictional projects stands, in degrees from the city's middle. */
const CLUSTERS: readonly { latitude: number; longitude: number }[] = [
  { latitude: 0, longitude: 0 },
  { latitude: 0.07, longitude: -0.05 },
  { latitude: -0.08, longitude: -0.03 },
  { latitude: 0.03, longitude: 0.06 },
  { latitude: -0.04, longitude: -0.1 },
];

const sampleMiddle = (() => {
  const placed = SAMPLE_PROJECTS.filter(
    (project) => project.latitude !== null && project.longitude !== null,
  );
  const sum = placed.reduce(
    (total, project) => ({
      latitude: total.latitude + (project.latitude ?? 0),
      longitude: total.longitude + (project.longitude ?? 0),
    }),
    { latitude: 0, longitude: 0 },
  );
  return {
    latitude: sum.latitude / Math.max(placed.length, 1),
    longitude: sum.longitude / Math.max(placed.length, 1),
  };
})();

/** Fictional projects for a city: the sample projects copied into a few clusters around the city's middle. */
export function madeUpCity(city: ExploreCityKey | null): ExploreProject[] {
  const middle = CITY_GROUNDS[city ?? "chennai"].middle;
  return CLUSTERS.flatMap((cluster, clusterIndex) =>
    SAMPLE_PROJECTS.map((project, index) => {
      const number = clusterIndex * SAMPLE_PROJECTS.length + index + 1;
      const builder = (clusterIndex * 3 + index) % 7;
      return {
        ...project,
        id: `00000000-0000-4000-d000-${String(number).padStart(12, "0")}`,
        slug: `made-up-${number}`,
        name: "",
        builderId: `00000000-0000-4000-e000-${String(builder + 1).padStart(12, "0")}`,
        builderName: "",
        locality: "",
        city: "",
        latitude:
          project.latitude === null
            ? null
            : middle.latitude + cluster.latitude + (project.latitude - sampleMiddle.latitude),
        longitude:
          project.longitude === null
            ? null
            : middle.longitude + cluster.longitude + (project.longitude - sampleMiddle.longitude),
        coverPath: null,
        featured: false,
        sponsored: false,
        // The sample's made-up amenities: a guest never sees a real project's list.
        amenities: [...project.amenities],
      };
    }),
  );
}
