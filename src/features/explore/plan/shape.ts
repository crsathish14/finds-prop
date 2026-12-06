import type { ExploreProject, ExplorePropertyType, ExploreStatus } from "../types";
import {
  AMENITY_SIZE,
  amenityKinds,
  freeSpot,
  type AmenityKind,
  type AmenityPlan,
} from "./amenities";
import { guessCount, guessTowers } from "./guess";
import { planElevation, type ElevationPlan } from "./elevation";
import { CAR_COLOURS, FLOOR_HEIGHT, GROUND_FLOOR_HEIGHT } from "./measures";
import { between, hashText, pick, seededRandom, type RandomSource } from "./random";

/**
 * The building plan of one project (ADR-234): what stands on its site, in metres, from the project's own data. Pure:
 * the same project always gives the same plan, so the drawing kits stay simple and the rules are unit tested.
 * Local site coordinates: the site's middle is (0, 0), x runs east, z runs south (the gate side, towards the camera
 * of the city view), y is up.
 */

export { CAR_COLOURS, FLOOR_HEIGHT, GROUND_FLOOR_HEIGHT } from "./measures";

export type SiteKind = "apartment" | "villa" | "plot" | "office" | "co_working" | "vacant_land";

export type TowerPlan = {
  east: number;
  south: number;
  width: number;
  depth: number;
  /** Floors above the ground floor (the N of G + N), as drawn. */
  floors: number;
  flatsPerFloor: number;
  /** Glass offices have no balconies. */
  glass: boolean;
  /** The project's described building (ADR-237), drawn instead of the guessed tower; absent without a description. */
  elevation?: ElevationPlan;
};

export type VillaPlan = {
  east: number;
  south: number;
  width: number;
  depth: number;
  rotation: number;
};
export type PlotCell = {
  east: number;
  south: number;
  width: number;
  depth: number;
  number: number;
};
export type BoxPlan = { east: number; south: number; width: number; depth: number };
export type TreeKind = "round" | "cone";
export type TreePlan = { east: number; south: number; kind: TreeKind; scale: number };
export type CarPlan = { east: number; south: number; rotation: number; colour: number };
export type CranePlan = { east: number; south: number; height: number };
export type BoardPlan = { east: number; south: number };
export type LowBlockPlan = BoxPlan & { floors: number };

export type SitePlan = {
  projectId: string;
  kind: SiteKind;
  /** The site's size (the compound wall or fence), in metres. */
  width: number;
  depth: number;
  /** Half the diagonal: the circle that holds the whole site (used to keep sites apart). */
  radius: number;
  /** The tallest point, for tags and the camera. */
  height: number;
  towers: TowerPlan[];
  villas: VillaPlan[];
  plots: PlotCell[];
  /** Internal roads of a villa row or a plot layout. */
  roads: BoxPlan[];
  lowBlock: LowBlockPlan | null;
  /** A compound wall (towers, villas, offices) or a light fence (plots, empty land). */
  boundary: "wall" | "fence";
  /** The gate, in the middle of the south (+z) side. */
  gate: { east: number; south: number; width: number };
  /** The amenities of the project's own list that the scene draws (plan/amenities.ts), each on open ground. */
  amenities: AmenityPlan[];
  trees: TreePlan[];
  cars: CarPlan[];
  crane: CranePlan | null;
  board: BoardPlan | null;
  /** Indexes into the scene's wall and glass colour lists; the same for every project of a builder. */
  wallColour: number;
  glassColour: number;
  /** True when towers or floors were guessed from the units. */
  guessed: boolean;
};

/** How many wall and glass colours the scene offers (tokens in src/styles/explore.css). */
export const WALL_COLOURS = 6;
export const GLASS_COLOURS = 4;
/** How far a tower site's front pool keeps from the middle line (the drive from the gate is 6 m wide). */
const POOL_DRIVE_CLEAR = 4.5;

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** The kind of site a property type is drawn as; an unknown type is drawn as an apartment. */
export function siteKindOf(propertyType: ExplorePropertyType | null): SiteKind {
  switch (propertyType) {
    case "villa":
      return "villa";
    case "plot":
      return "plot";
    case "office":
      return "office";
    case "co_working":
      return "co_working";
    case "vacant_land":
      return "vacant_land";
    default:
      return "apartment";
  }
}

/** A builder's colours: the same wall colour and glass tint for every project of theirs. */
export function builderColours(builderId: string): { wall: number; glass: number } {
  const hash = hashText(builderId);
  return { wall: hash % WALL_COLOURS, glass: (hash >>> 8) % GLASS_COLOURS };
}

/** The side of a square site for a land area, squeezed so a big layout does not swallow the city. */
export function sideForAcres(acres: number | null, fallback: number, low: number, high: number) {
  if (acres === null || !Number.isFinite(acres) || acres <= 0) return fallback;
  return clamp(Math.sqrt(acres * 4046.86) * 0.45, low, high);
}

export type Draft = Omit<
  SitePlan,
  | "projectId"
  | "radius"
  | "wallColour"
  | "glassColour"
  | "trees"
  | "cars"
  | "crane"
  | "board"
  | "gate"
> & { parking: BoxPlan | null };

function towerSite(project: ExploreProject, office: boolean, kinds: AmenityKind[]): Draft {
  const guess = guessTowers({
    totalUnits: project.totalUnits,
    towerCount: project.towerCount,
    floorCount: project.floorCount,
    office,
  });
  // A described building (ADR-237) takes its size from its outline; its height still comes from the floors.
  const description = project.elevation ?? null;
  const described = description
    ? (index: number) => planElevation(description, guess.floors, `${project.id}-${index}`)
    : null;
  const first = described ? described(0) : null;
  const width = first ? first.width : office ? 26 : 10 + guess.flatsPerFloor * 2.4;
  const depth = first ? first.depth : office ? 20 : 14;
  const columns = Math.ceil(Math.sqrt(guess.towers));
  const rows = Math.ceil(guess.towers / columns);
  const stepX = width + 14;
  const stepZ = depth + 16;
  const towers: TowerPlan[] = [];
  for (let index = 0; index < guess.towers; index += 1) {
    const column = index % columns;
    const row = Math.floor(index / columns);
    const inRow = row === rows - 1 ? guess.towers - row * columns : columns;
    towers.push({
      east: (column - (inRow - 1) / 2) * stepX,
      south: (row - (rows - 1) / 2) * stepZ - 10,
      width,
      depth,
      floors: guess.floors,
      flatsPerFloor: guess.flatsPerFloor,
      glass: office,
      ...(described ? { elevation: index === 0 && first ? first : described(index) } : {}),
    });
  }
  const builtWidth = columns * stepX;
  const builtDepth = rows * stepZ;
  const siteWidth = Math.max(builtWidth + 16, 44);
  const siteDepth = builtDepth + 34;
  // A listed pool keeps its place in front of the towers, beside a shorter parking strip, when the site is wide
  // enough for both beside the drive; otherwise it is placed like any other amenity.
  const hasPool =
    !office &&
    kinds.includes("pool") &&
    siteWidth / 4 - AMENITY_SIZE.pool.long / 2 >= POOL_DRIVE_CLEAR;
  const front = siteDepth / 2;
  return {
    kind: office ? "office" : "apartment",
    width: siteWidth,
    depth: siteDepth,
    height: GROUND_FLOOR_HEIGHT + guess.floors * FLOOR_HEIGHT + 6,
    towers,
    villas: [],
    plots: [],
    roads: [],
    lowBlock: null,
    boundary: "wall",
    amenities: hasPool
      ? [
          {
            kind: "pool",
            east: -siteWidth / 4,
            south: front - 12,
            width: AMENITY_SIZE.pool.long,
            depth: AMENITY_SIZE.pool.short,
          },
        ]
      : [],
    parking: {
      east: hasPool ? siteWidth / 4 : 0,
      south: front - 11,
      width: hasPool ? siteWidth / 2 - 8 : siteWidth - 16,
      depth: 8,
    },
    guessed: guess.guessed,
  };
}

function villaSite(project: ExploreProject): Draft {
  const count = guessCount(project.totalUnits, 8, 24);
  const perRow = Math.min(6, count);
  const rows = Math.ceil(count / perRow);
  const cellWidth = 14;
  const cellDepth = 18;
  const roadDepth = 7;
  const villas: VillaPlan[] = [];
  const roads: BoxPlan[] = [];
  // Two rows face each other across a road; then the next pair.
  const pairDepth = cellDepth * 2 + roadDepth;
  const pairs = Math.ceil(rows / 2);
  const totalDepth = pairs * pairDepth + (pairs - 1) * 4;
  for (let index = 0; index < count; index += 1) {
    const row = Math.floor(index / perRow);
    const column = index % perRow;
    const inRow = Math.min(perRow, count - row * perRow);
    const pair = Math.floor(row / 2);
    const pairTop = -totalDepth / 2 + pair * (pairDepth + 4);
    const north = row % 2 === 0;
    villas.push({
      east: (column - (inRow - 1) / 2) * cellWidth,
      south: north ? pairTop + cellDepth / 2 : pairTop + cellDepth + roadDepth + cellDepth / 2,
      width: 9,
      depth: 10,
      // Each villa faces the road between its pair of rows.
      rotation: north ? 0 : Math.PI,
    });
    if (column === 0 && north) {
      roads.push({
        east: 0,
        south: pairTop + cellDepth + roadDepth / 2,
        width: perRow * cellWidth,
        depth: roadDepth,
      });
    }
  }
  const width = perRow * cellWidth + 14;
  const depth = totalDepth + 16;
  return {
    kind: "villa",
    width,
    depth,
    height: 12,
    towers: [],
    villas,
    plots: [],
    roads,
    lowBlock: null,
    boundary: "wall",
    amenities: [],
    parking: null,
    guessed: project.totalUnits === null,
  };
}

function plotSite(project: ExploreProject): Draft {
  const count = guessCount(project.totalUnits, 20, 60);
  const side = sideForAcres(project.landAreaAcres, 0, 50, 150);
  const perRow = clamp(Math.round(Math.sqrt(count * 1.4)), 3, 10);
  const rows = Math.ceil(count / perRow);
  const baseWidth = perRow * 9;
  const baseDepth = rows * 12 + Math.floor(rows / 2) * 7;
  // A land area, when given, stretches the cells to fill it.
  const scale = side > 0 ? clamp(side / Math.max(baseWidth, baseDepth), 0.8, 1.6) : 1;
  const cellWidth = 9 * scale;
  const cellDepth = 12 * scale;
  const roadDepth = 7;
  const plots: PlotCell[] = [];
  const roads: BoxPlan[] = [];
  const totalDepth = rows * cellDepth + Math.floor(rows / 2) * roadDepth;
  let south = -totalDepth / 2;
  for (let row = 0; row < rows; row += 1) {
    const inRow = Math.min(perRow, count - row * perRow);
    for (let column = 0; column < inRow; column += 1) {
      plots.push({
        east: (column - (perRow - 1) / 2) * cellWidth,
        south: south + cellDepth / 2,
        width: cellWidth - 0.8,
        depth: cellDepth - 0.8,
        number: row * perRow + column + 1,
      });
    }
    south += cellDepth;
    if (row % 2 === 0 && row < rows - 1) {
      roads.push({
        east: 0,
        south: south + roadDepth / 2,
        width: perRow * cellWidth,
        depth: roadDepth,
      });
      south += roadDepth;
    }
  }
  const width = perRow * cellWidth + 14;
  const depth = totalDepth + 18;
  // The road from the gate up the middle.
  roads.push({ east: 0, south: depth / 2 - 4, width: 7, depth: 8 });
  return {
    kind: "plot",
    width,
    depth,
    height: 4,
    towers: [],
    villas: [],
    plots,
    roads,
    lowBlock: null,
    boundary: "fence",
    amenities: [],
    parking: null,
    guessed: project.totalUnits === null,
  };
}

function coworkingSite(): Draft {
  return {
    kind: "co_working",
    width: 50,
    depth: 44,
    height: GROUND_FLOOR_HEIGHT + 2 * FLOOR_HEIGHT + 4,
    towers: [],
    villas: [],
    plots: [],
    roads: [],
    lowBlock: { east: 0, south: -6, width: 32, depth: 20, floors: 2 },
    boundary: "wall",
    amenities: [],
    parking: { east: 0, south: 14, width: 34, depth: 8 },
    guessed: false,
  };
}

function landSite(project: ExploreProject): Draft {
  const side = sideForAcres(project.landAreaAcres, 50, 30, 120);
  return {
    kind: "vacant_land",
    width: side,
    depth: side,
    height: 3,
    towers: [],
    villas: [],
    plots: [],
    roads: [],
    lowBlock: null,
    boundary: "fence",
    amenities: [],
    parking: null,
    guessed: false,
  };
}

/** Is this spot inside any of the boxes, with a margin? */
function blocked(east: number, south: number, boxes: BoxPlan[], margin: number): boolean {
  return boxes.some(
    (box) =>
      Math.abs(east - box.east) < box.width / 2 + margin &&
      Math.abs(south - box.south) < box.depth / 2 + margin,
  );
}

/** A box grown by `margin` on every side. */
function grown(box: BoxPlan, margin: number): BoxPlan {
  return {
    east: box.east,
    south: box.south,
    width: box.width + margin * 2,
    depth: box.depth + margin * 2,
  };
}

/** Where the crane stands (north corner, on `side`), or null without one. */
function craneSpot(draft: Draft, side: number): { east: number; south: number } {
  return { east: side * (draft.width / 2 - 5), south: -draft.depth / 2 + 6 };
}

/**
 * Everything on a site that an amenity must keep clear of: the towers with their balconies and canopies, the villas
 * with their porches and front gardens, plots, roads, the co-working block, the parking strip, amenities already
 * placed, the entrance and front grounds of plan step 7b (the band along the front wall with its hedges, benches,
 * cabin and site board, and the drive in from the gate) and the crane.
 */
export function siteTaken(draft: Draft, craneSide: number | null): BoxPlan[] {
  const front = draft.depth / 2;
  const drive = Math.min(draft.depth * 0.3, 18);
  return [
    ...draft.towers.map((tower) => grown(tower, 3.5)),
    ...draft.villas.map((villa) => grown(villa, 4)),
    ...draft.plots,
    ...draft.roads,
    ...(draft.lowBlock ? [grown(draft.lowBlock, 2)] : []),
    ...(draft.parking ? [draft.parking] : []),
    ...draft.amenities,
    { east: 0, south: front - 2.75, width: draft.width, depth: 5.5 },
    { east: 0, south: front - drive / 2, width: 8, depth: drive },
    ...(craneSide === null ? [] : [{ ...craneSpot(draft, craneSide), width: 8, depth: 8 }]),
  ];
}

/** The draft with everything on it moved `by` metres south (the site grows to the north). */
function shifted(draft: Draft, by: number): Draft {
  const move = <Item extends { south: number }>(item: Item): Item => ({
    ...item,
    south: item.south + by,
  });
  return {
    ...draft,
    depth: draft.depth + by * 2,
    towers: draft.towers.map(move),
    villas: draft.villas.map(move),
    plots: draft.plots.map(move),
    roads: draft.roads.map(move),
    lowBlock: draft.lowBlock ? move(draft.lowBlock) : null,
    parking: draft.parking ? move(draft.parking) : null,
    amenities: draft.amenities.map(move),
  };
}

/** How many times a site may grow to make room. */
const GROWTHS = 6;

/**
 * Puts each listed amenity on the site's open ground, nearest the open middle first. When one does not fit (villa
 * rows and plot layouts fill their site), the site grows a strip on its north side and tries again; after
 * `GROWTHS` strips, what still does not fit is left out.
 */
export function withAmenities(
  draft: Draft,
  kinds: readonly AmenityKind[],
  craneSide: number | null,
): Draft {
  let current = draft;
  let left = kinds.filter((kind) => !current.amenities.some((placed) => placed.kind === kind));
  for (let round = 0; left.length > 0; round += 1) {
    const missed: AmenityKind[] = [];
    for (const kind of left) {
      const spot = freeSpot(current, AMENITY_SIZE[kind], siteTaken(current, craneSide), {
        east: 0,
        south: 0,
      });
      if (spot) current = { ...current, amenities: [...current.amenities, { kind, ...spot }] };
      else missed.push(kind);
    }
    left = missed;
    if (left.length === 0 || round >= GROWTHS) break;
    const strip = Math.max(...left.map((kind) => AMENITY_SIZE[kind].short)) + 3;
    current = shifted(current, strip / 2);
  }
  return current;
}

/** Trees along the inside of the boundary, kept clear of buildings, roads, the amenities and the gate. */
function treesFor(draft: Draft, random: RandomSource): TreePlan[] {
  if (draft.kind === "vacant_land") {
    const trees: TreePlan[] = [];
    const count = 3 + Math.floor(random() * 3);
    for (let index = 0; index < count; index += 1) {
      trees.push({
        east: between(random, -draft.width / 2 + 4, draft.width / 2 - 4),
        south: between(random, -draft.depth / 2 + 4, draft.depth / 2 - 4),
        kind: random() < 0.5 ? "round" : "cone",
        scale: between(random, 0.7, 1.2),
      });
    }
    return trees;
  }
  if (draft.kind === "plot") return [];
  const taken: BoxPlan[] = [
    ...draft.towers,
    ...draft.villas,
    ...draft.roads,
    ...draft.amenities,
    ...(draft.parking ? [draft.parking] : []),
    ...(draft.lowBlock ? [draft.lowBlock] : []),
    { east: 0, south: draft.depth / 2, width: 12, depth: 8 },
  ];
  const trees: TreePlan[] = [];
  const inset = 3;
  const spacing = 9;
  const edges: [number, number, number, number][] = [
    [
      -draft.width / 2 + inset,
      -draft.depth / 2 + inset,
      draft.width / 2 - inset,
      -draft.depth / 2 + inset,
    ],
    [
      -draft.width / 2 + inset,
      draft.depth / 2 - inset,
      draft.width / 2 - inset,
      draft.depth / 2 - inset,
    ],
    [
      -draft.width / 2 + inset,
      -draft.depth / 2 + inset,
      -draft.width / 2 + inset,
      draft.depth / 2 - inset,
    ],
    [
      draft.width / 2 - inset,
      -draft.depth / 2 + inset,
      draft.width / 2 - inset,
      draft.depth / 2 - inset,
    ],
  ];
  for (const [fromX, fromZ, toX, toZ] of edges) {
    const length = Math.hypot(toX - fromX, toZ - fromZ);
    const steps = Math.max(1, Math.floor(length / spacing));
    for (let step = 0; step <= steps; step += 1) {
      const share = step / steps;
      const east = fromX + (toX - fromX) * share + between(random, -1, 1);
      const south = fromZ + (toZ - fromZ) * share + between(random, -1, 1);
      if (blocked(east, south, taken, 2.5)) continue;
      if (trees.some((tree) => Math.hypot(tree.east - east, tree.south - south) < 5)) continue;
      trees.push({
        east: east,
        south: south,
        kind: random() < 0.65 ? "round" : "cone",
        scale: between(random, 0.8, 1.25),
      });
    }
  }
  return trees;
}

/** Cars in the parking strip (or beside the villas' porches, which the villa kit draws itself). */
function carsFor(draft: Draft, random: RandomSource): CarPlan[] {
  const parking = draft.parking;
  if (!parking) return [];
  const slots = Math.floor(parking.width / 3.2);
  const cars: CarPlan[] = [];
  for (let slot = 0; slot < slots; slot += 1) {
    if (random() < 0.35) continue;
    cars.push({
      east: parking.east - parking.width / 2 + 1.6 + slot * 3.2,
      south: parking.south + between(random, -0.3, 0.3),
      rotation: Math.PI / 2 + (random() < 0.5 ? 0 : Math.PI),
      colour: Math.floor(random() * CAR_COLOURS),
    });
  }
  return cars;
}

/** The plan of one project's site. */
export function planSite(project: ExploreProject): SitePlan {
  const kind = siteKindOf(project.propertyType);
  const kinds = kind === "vacant_land" ? [] : amenityKinds(project.amenities);
  const plain =
    kind === "villa"
      ? villaSite(project)
      : kind === "plot"
        ? plotSite(project)
        : kind === "co_working"
          ? coworkingSite()
          : kind === "vacant_land"
            ? landSite(project)
            : towerSite(project, kind === "office", kinds);
  const random = seededRandom(project.id);
  const colours = builderColours(project.builderId);
  const status: ExploreStatus | null = project.status;
  const side = random() < 0.5 ? -1 : 1;
  const hasCrane = status === "under_construction" && kind !== "plot" && kind !== "vacant_land";
  const draft = withAmenities(plain, kinds, hasCrane ? side : null);
  const clubhouse = draft.amenities.some((amenity) => amenity.kind === "clubhouse");
  return {
    ...draft,
    projectId: project.id,
    // A clubhouse on a plot layout stands taller than the plots.
    height: clubhouse
      ? Math.max(draft.height, GROUND_FLOOR_HEIGHT + FLOOR_HEIGHT + 2)
      : draft.height,
    radius: Math.hypot(draft.width, draft.depth) / 2,
    gate: {
      east: 0,
      south: draft.depth / 2,
      width: kind === "plot" || kind === "vacant_land" ? 7 : 6,
    },
    trees: treesFor(draft, random),
    cars: carsFor(draft, random),
    crane: hasCrane ? { ...craneSpot(draft, side), height: draft.height + 10 } : null,
    board:
      status === "new_launch"
        ? { east: -side * (draft.width / 2 - 4), south: draft.depth / 2 - 2 }
        : null,
    wallColour: colours.wall,
    glassColour: colours.glass,
  };
}

/** A tree kind, picked the same way for the same seed (used by the ground for parks). */
export function treeKindFor(random: RandomSource): TreeKind {
  return pick(random, ["round", "round", "cone"] as const);
}
