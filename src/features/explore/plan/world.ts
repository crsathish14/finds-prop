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
  /** The land beside the sea as a closed outline (the ground plane with the sea cut out); null: the whole plane. */
  land: ScenePoint[] | null;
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

/** Is the point inside a closed outline (the sea)? Even-odd rule, so it holds beyond the ends of the coast too. */
export function inOutline(point: ScenePoint, outline: readonly ScenePoint[]): boolean {
  let inside = false;
  for (let index = 0; index < outline.length; index += 1) {
    const from = outline[index === 0 ? outline.length - 1 : index - 1];
    const to = outline[index];
    if (!from || !to) continue;
    const fromBelow = from.south > point.south;
    const toBelow = to.south > point.south;
    if (fromBelow === toBelow) continue;
    const crossing =
      from.east + ((point.south - from.south) / (to.south - from.south)) * (to.east - from.east);
    if (point.east < crossing) inside = !inside;
  }
  return inside;
}

/** How wide each flat line of the ground is drawn (scene metres); a road's kerb is its widest part. */
export const LINE_WIDTH = { coast: 28, river: 22, road: 16 } as const satisfies Record<
  GroundLineKind,
  number
>;
/** How wide the sand along the coast is drawn; half of it lies on the land side. */
export const SAND_WIDTH = LINE_WIDTH.coast;
/** Beach kept between a site's edge and the sand. */
const BEACH = 8;
/** How gently a bent coast returns to its drawn line: metres back west for every metre along it. */
const BEND_SLOPE = 0.6;
/** The longest piece of a bent coast, so it bends round a site smoothly. */
const BEND_STEP = 4;
/** How far inland a river still follows the coast's bend (so its mouth reaches the moved shore). */
const MOUTH_REACH = 60;

type Circle = { east: number; south: number; radius: number };

/** Points every `step` metres or closer along a line. */
function resample(line: readonly ScenePoint[], step: number): ScenePoint[] {
  const result: ScenePoint[] = [];
  for (let index = 0; index < line.length - 1; index += 1) {
    const from = line[index];
    const to = line[index + 1];
    if (!from || !to) continue;
    const pieces = Math.max(
      1,
      Math.ceil(Math.hypot(to.east - from.east, to.south - from.south) / step),
    );
    for (let piece = 0; piece < pieces; piece += 1) {
      const share = piece / pieces;
      result.push({
        east: from.east + (to.east - from.east) * share,
        south: from.south + (to.south - from.south) * share,
      });
    }
  }
  const last = line.at(-1);
  if (last) result.push({ ...last });
  return result;
}

/**
 * Bends a coast with the sea to its east seaward, so it clears every site by `clearance` metres (the squeeze shrinks
 * a few kilometres of real shore to a few scene metres, and nudging pushes edge sites further out; the sites stay
 * where they are and the shore makes room). The coast runs north to south (its `south` grows); it is first stretched
 * straight north and south to cover every site, and each point is moved east only, so it stays a simple line. The
 * bend fades back to the drawn line at `BEND_SLOPE`. Returns the bent coast and how far each point moved east.
 */
export function bendCoast(
  coast: readonly ScenePoint[],
  sites: readonly Circle[],
  clearance: number,
): { coast: ScenePoint[]; moved: number[] } {
  const first = coast[0];
  const last = coast.at(-1);
  if (!first || !last) return { coast: [...coast], moved: coast.map(() => 0) };
  let north = first.south;
  let south = last.south;
  for (const site of sites) {
    north = Math.min(north, site.south - site.radius - clearance - 1);
    south = Math.max(south, site.south + site.radius + clearance + 1);
  }
  const stretched = [
    ...(north < first.south ? [{ east: first.east, south: north }] : []),
    ...coast,
    ...(south > last.south ? [{ east: last.east, south }] : []),
  ];
  const drawn = resample(stretched, BEND_STEP);
  // The least east each point must reach to stay out of every site's circle (with the clearance).
  const needed = drawn.map((point) => {
    let east = point.east;
    for (const site of sites) {
      // Half a metre more, for the straight pieces between the points (they cut a circle's edge by a few cm).
      const reach = site.radius + clearance + 0.5;
      const across = point.south - site.south;
      if (Math.abs(across) >= reach) continue;
      east = Math.max(east, site.east + Math.sqrt(reach * reach - across * across));
    }
    return east;
  });
  const pushed = drawn
    .map((point, index) => ({ south: point.south, east: needed[index] ?? point.east }))
    .filter((point, index) => point.east > (drawn[index]?.east ?? point.east));
  const bent = drawn.map((point, index) => {
    let east = needed[index] ?? point.east;
    for (const push of pushed) {
      east = Math.max(east, push.east - BEND_SLOPE * Math.abs(push.south - point.south));
    }
    return { east, south: point.south };
  });
  return {
    coast: bent,
    moved: bent.map((point, index) => point.east - (drawn[index]?.east ?? point.east)),
  };
}

/** Room kept between a site's edge and a road or river that passes it (metres). */
const SITE_KERB = 3;

/**
 * Splits a road or river into the runs that stay clear of every site: the typed lines are rough, so a line may pass
 * where a site stands; it stops at the site's edge and goes on beyond it instead of running through the buildings.
 * Runs shorter than two points are dropped.
 */
export function clearOfSites(
  line: readonly ScenePoint[],
  sites: readonly Circle[],
  room: number,
): ScenePoint[][] {
  const runs: ScenePoint[][] = [];
  let run: ScenePoint[] = [];
  for (const point of resample(line, BEND_STEP)) {
    const blocked = sites.some(
      (site) => Math.hypot(point.east - site.east, point.south - site.south) < site.radius + room,
    );
    if (blocked) {
      if (run.length > 1) runs.push(run);
      run = [];
    } else run.push(point);
  }
  if (run.length > 1) runs.push(run);
  return runs;
}

/** How far the coast moved east at a given `south` (between its points; nothing beyond its ends). */
function movedAt(coast: readonly ScenePoint[], moved: readonly number[], south: number): number {
  for (let index = 0; index < coast.length - 1; index += 1) {
    const from = coast[index];
    const to = coast[index + 1];
    if (!from || !to || south < from.south || south > to.south) continue;
    const share = to.south === from.south ? 0 : (south - from.south) / (to.south - from.south);
    return (moved[index] ?? 0) + ((moved[index + 1] ?? 0) - (moved[index] ?? 0)) * share;
  }
  return 0;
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
  const squeezed: SceneLine[] = (ground?.lines ?? []).map((line) => ({
    kind: line.kind,
    points: densify(line.points).map((point) => placeOf(middle, point, CITY_SQUEEZE)),
  }));
  const drawnCoast = squeezed.find((line) => line.kind === "coast")?.points ?? null;
  let lines = squeezed;
  let coast: ScenePoint[] | null = null;
  let sea: ScenePoint[] | null = null;
  let land: ScenePoint[] | null = null;
  if (drawnCoast && drawnCoast.length > 1 && ground?.sea === "east") {
    // The shore makes room for the sites (they never stand in the water), and river mouths follow it.
    const bent = bendCoast(
      drawnCoast,
      nudged.map((site) => ({ east: site.east, south: site.south, radius: site.radius })),
      SAND_WIDTH / 2 + BEACH,
    );
    const bentCoast = bent.coast;
    coast = bentCoast;
    lines = squeezed.map((line) => {
      if (line.kind === "coast") return { kind: line.kind, points: bentCoast };
      if (line.kind !== "river") return line;
      return {
        kind: line.kind,
        points: line.points.map((point) => {
          const fade = 1 - distanceToLine(point, drawnCoast) / MOUTH_REACH;
          if (fade <= 0) return point;
          return {
            east: point.east + movedAt(bentCoast, bent.moved, point.south) * fade,
            south: point.south,
          };
        }),
      };
    });
    const first = bentCoast[0] as ScenePoint;
    const last = bentCoast.at(-1) as ScenePoint;
    // The same reach as the land plane drawn for a city without a sea; land and sea meet at the coast, never overlap.
    const far = groundRadius * 2;
    sea = [
      { east: first.east, south: -far },
      ...bentCoast,
      { east: last.east, south: far },
      { east: far, south: far },
      { east: far, south: -far },
    ];
    land = [
      { east: -far, south: -far },
      { east: first.east, south: -far },
      ...bentCoast,
      { east: last.east, south: far },
      { east: -far, south: far },
    ];
  }

  // Roads and rivers stop at a site's edge instead of running through it.
  const circles = nudged.map((site) => ({
    east: site.east,
    south: site.south,
    radius: site.radius,
  }));
  lines = lines.flatMap((line) =>
    line.kind === "coast"
      ? [line]
      : clearOfSites(line.points, circles, LINE_WIDTH[line.kind] / 2 + SITE_KERB).map((points) => ({
          kind: line.kind,
          points,
        })),
  );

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
    if (sea && inOutline(point, sea)) continue;
    if (coast && distanceToLine(point, coast) < SAND_WIDTH / 2 + 6) continue;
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
    land,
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
