import type { ExploreCityKey, ExploreProject } from "../types";
import { CITY_GROUNDS, type GroundLineKind } from "./cities";
import {
  boundsOf,
  CITY_SQUEEZE,
  middleOf,
  nudgeApart,
  placeOf,
  type LatLng,
  type ScenePoint,
} from "./place";
import { between, seededRandom } from "./random";
import { planSite, type SitePlan, type TreeKind } from "./shape";

/**
 * The plan of a whole city (ADR-234): every project with a map point placed and planned, the hand-drawn ground in
 * scene metres, the area names at the middle of each area's projects, and one tag per builder over their tallest
 * project. Pure: the drawing kits only draw what this says.
 */

export type PlacedSite = {
  project: ExploreProject;
  plan: SitePlan;
  east: number;
  south: number;
};

export type SceneLine = { kind: GroundLineKind; points: ScenePoint[] };

export type AreaLabel = {
  name: string;
  east: number;
  south: number;
  projects: number;
  builders: number;
};

export type BuilderMark = {
  builderId: string;
  builderName: string;
  /** The project the builder's tag floats over (their tallest). */
  anchorProjectId: string;
  projectIds: string[];
  /** The builder's areas, most projects first. */
  areas: string[];
  sponsored: boolean;
  featured: boolean;
};

export type GroundTree = { east: number; south: number; kind: TreeKind; scale: number };

export type CityPlan = {
  city: ExploreCityKey | null;
  middle: LatLng;
  sites: PlacedSite[];
  /** Projects left out because they have no map point. */
  unplaced: ExploreProject[];
  lines: SceneLine[];
  /** The sea, as a closed outline, when the city has a coast. */
  sea: ScenePoint[] | null;
  areas: AreaLabel[];
  builders: BuilderMark[];
  trees: GroundTree[];
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  /** Half the size of the ground plane to draw. */
  groundRadius: number;
};

const hasPoint = (
  project: ExploreProject,
): project is ExploreProject & { latitude: number; longitude: number } =>
  typeof project.latitude === "number" &&
  typeof project.longitude === "number" &&
  Number.isFinite(project.latitude) &&
  Number.isFinite(project.longitude);

/** Extra points between the typed ones, so a line still bends smoothly after the squeeze. */
export function densify(points: readonly LatLng[], pieces = 8): LatLng[] {
  const result: LatLng[] = [];
  for (let index = 0; index < points.length - 1; index += 1) {
    const from = points[index];
    const to = points[index + 1];
    if (!from || !to) continue;
    for (let piece = 0; piece < pieces; piece += 1) {
      const share = piece / pieces;
      result.push({
        latitude: from.latitude + (to.latitude - from.latitude) * share,
        longitude: from.longitude + (to.longitude - from.longitude) * share,
      });
    }
  }
  const last = points.at(-1);
  if (last) result.push(last);
  return result;
}

/** Distance from a point to a line made of segments. */
export function distanceToLine(point: ScenePoint, line: readonly ScenePoint[]): number {
  let best = Infinity;
  for (let index = 0; index < line.length - 1; index += 1) {
    const from = line[index];
    const to = line[index + 1];
    if (!from || !to) continue;
    const dx = to.east - from.east;
    const dz = to.south - from.south;
    const length = dx * dx + dz * dz;
    const share =
      length === 0
        ? 0
        : Math.max(
            0,
            Math.min(1, ((point.east - from.east) * dx + (point.south - from.south) * dz) / length),
          );
    best = Math.min(
      best,
      Math.hypot(point.east - (from.east + dx * share), point.south - (from.south + dz * share)),
    );
  }
  return best;
}

/** Is the point on the sea side of the coast (east of it at the same z)? */
function inSea(point: ScenePoint, coast: readonly ScenePoint[]): boolean {
  for (let index = 0; index < coast.length - 1; index += 1) {
    const from = coast[index];
    const to = coast[index + 1];
    if (!from || !to) continue;
    const low = Math.min(from.south, to.south);
    const high = Math.max(from.south, to.south);
    if (point.south < low || point.south > high || high === low) continue;
    const share = (point.south - from.south) / (to.south - from.south);
    return point.east > from.east + (to.east - from.east) * share;
  }
  return false;
}

/** Plans a city from its live projects. `city` picks the hand-drawn ground; null draws a plain ground. */
export function planCity(
  projects: readonly ExploreProject[],
  city: ExploreCityKey | null,
): CityPlan {
  const ground = city ? CITY_GROUNDS[city] : null;
  // Sorted by id first, so the middle and the nudge do not depend on the order the rows came in.
  const ordered = [...projects].sort((first, second) => first.id.localeCompare(second.id));
  const placeable = ordered.filter(hasPoint);
  const unplaced = ordered.filter((project) => !hasPoint(project));
  const middle = middleOf(placeable, ground?.middle ?? { latitude: 13, longitude: 80.2 });

  // Place, plan and nudge apart.
  const drafts = placeable.map((project) => {
    const plan = planSite(project);
    const point = placeOf(middle, project, CITY_SQUEEZE);
    return {
      id: project.id,
      east: point.east,
      south: point.south,
      radius: plan.radius,
      project,
      plan,
    };
  });
  const nudged = nudgeApart(drafts, 8);
  const sites: PlacedSite[] = nudged.map((site) => ({
    project: site.project,
    plan: site.plan,
    east: site.east,
    south: site.south,
  }));
  const bounds = boundsOf(nudged);
  const span = Math.max(bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ, 200);
  const groundRadius = span * 1.5 + 600;

  // The hand-drawn lines, squeezed like the projects.
  const lines: SceneLine[] = (ground?.lines ?? []).map((line) => ({
    kind: line.kind,
    points: densify(line.points).map((point) => placeOf(middle, point, CITY_SQUEEZE)),
  }));
  const coast = lines.find((line) => line.kind === "coast")?.points ?? null;
  let sea: ScenePoint[] | null = null;
  if (coast && coast.length > 1 && ground?.sea === "east") {
    const first = coast[0] as ScenePoint;
    const last = coast.at(-1) as ScenePoint;
    const far = groundRadius * 2;
    sea = [
      { east: first.east, south: Math.min(first.south, -far) },
      ...coast,
      { east: last.east, south: Math.max(last.south, far) },
      { east: far, south: far },
      { east: far, south: -far },
    ];
  }

  // Area names at the middle of each area's projects.
  const byArea = new Map<
    string,
    { name: string; east: number; south: number; projects: number; builders: Set<string> }
  >();
  for (const site of sites) {
    const name = site.project.locality.trim();
    if (!name) continue;
    const key = name.toLowerCase();
    const area = byArea.get(key) ?? {
      name,
      east: 0,
      south: 0,
      projects: 0,
      builders: new Set<string>(),
    };
    area.east += site.east;
    area.south += site.south;
    area.projects += 1;
    area.builders.add(site.project.builderId);
    byArea.set(key, area);
  }
  const areas: AreaLabel[] = [...byArea.values()]
    .map((area) => ({
      name: area.name,
      east: area.east / area.projects,
      south: area.south / area.projects,
      projects: area.projects,
      builders: area.builders.size,
    }))
    .sort(
      (first, second) => second.projects - first.projects || first.name.localeCompare(second.name),
    );

  // One mark per builder, over their tallest project.
  const byBuilder = new Map<string, PlacedSite[]>();
  for (const site of sites) {
    const list = byBuilder.get(site.project.builderId) ?? [];
    list.push(site);
    byBuilder.set(site.project.builderId, list);
  }
  const builders: BuilderMark[] = [...byBuilder.entries()]
    .map(([builderId, own]) => {
      const tallest = own.reduce((best, site) =>
        site.plan.height > best.plan.height ? site : best,
      );
      const areaCounts = new Map<string, number>();
      for (const site of own) {
        const name = site.project.locality.trim();
        if (name) areaCounts.set(name, (areaCounts.get(name) ?? 0) + 1);
      }
      return {
        builderId,
        builderName: tallest.project.builderName,
        anchorProjectId: tallest.project.id,
        projectIds: own.map((site) => site.project.id),
        areas: [...areaCounts.entries()]
          .sort((first, second) => second[1] - first[1] || first[0].localeCompare(second[0]))
          .map(([name]) => name),
        sponsored: own.some((site) => site.project.sponsored),
        featured: own.some((site) => site.project.featured),
      };
    })
    .sort((first, second) => first.builderName.localeCompare(second.builderName));

  // Trees on the open ground, clear of sites, roads, rivers and the sea.
  const random = seededRandom(`${city ?? "plain"}-ground`);
  const trees: GroundTree[] = [];
  const reach = span * 0.75 + 150;
  for (let attempt = 0; attempt < 900 && trees.length < 260; attempt += 1) {
    const point = { east: between(random, -reach, reach), south: between(random, -reach, reach) };
    if (
      sites.some(
        (site) =>
          Math.hypot(site.east - point.east, site.south - point.south) < site.plan.radius + 6,
      )
    )
      continue;
    if (lines.some((line) => line.kind !== "coast" && distanceToLine(point, line.points) < 12))
      continue;
    if (coast && (inSea(point, coast) || distanceToLine(point, coast) < 20)) continue;
    trees.push({
      ...point,
      kind: random() < 0.7 ? "round" : "cone",
      scale: between(random, 0.9, 1.6),
    });
  }

  return {
    city,
    middle,
    sites,
    unplaced,
    lines,
    sea,
    areas,
    builders,
    trees,
    bounds,
    groundRadius,
  };
}

/** The plan of one builder's world: the same placing, only their projects. */
export function planBuilder(
  projects: readonly ExploreProject[],
  city: ExploreCityKey | null,
): CityPlan {
  return planCity(projects, city);
}
