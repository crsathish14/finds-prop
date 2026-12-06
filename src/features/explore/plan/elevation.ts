import {
  clipPiece,
  inConvex,
  outlineOf,
  signedArea,
  type OutlineSide,
  type Spot,
} from "../elevation/outline";
import {
  DEFAULT_COLOURS,
  ELEVATION_MAX_FLOORS,
  WOOD_COLOURS,
  type ElevationColour,
  type GateKind,
  type Railing,
  type ScreenPattern,
  type WindowSize,
} from "../elevation/parts";
import type { ElevationBay, ElevationDescription, ElevationSide } from "../elevation/schema";
import { CAR_COLOURS, FLOOR_HEIGHT, GROUND_FLOOR_HEIGHT } from "./measures";
import { seededRandom, type RandomSource } from "./random";

/**
 * The building pieces of a project's building description (ADR-237): the description plus the project's own floors
 * (the N of G + N) become boxes, glass, panels, lights and plants at their places, in metres, in the tower's own frame
 * (its middle is (0, 0), east and south as in plan/shape.ts, the front facing south towards the gate). Pure and unit
 * tested; the drawing kits in scene/kits/elevation only draw what this says.
 *
 * Floors: 0 is the ground floor (G, open stilts or a closed ground floor), 1 to N above it, at the same heights as the
 * guessed towers (GROUND_FLOOR_HEIGHT, then FLOOR_HEIGHT each), so the floors a visitor taps line up with the drawing.
 * A side the description leaves out gets plain wall with windows spread evenly. A wing stops lower: no bay is drawn
 * on its side above it.
 */

/** A point in the tower's frame. */
export type Local = { east: number; south: number };

/**
 * A box (or, for panels, an upright square) at its place: `east`/`south` its middle on the ground plan, `up` its
 * bottom, `turn` the turn round the up axis that faces its front (+z) out of the wall, `width` along the wall,
 * `height` up, `depth` out from the wall.
 */
export type Placed = {
  east: number;
  south: number;
  up: number;
  turn: number;
  width: number;
  height: number;
  depth: number;
};

export type ElevationSolid = Placed & { colour: ElevationColour };
/** A pane of window glass: which side and floor it is on, and whether it is lit in the evening. */
export type ElevationGlass = Placed & { side: number; floor: number; lit: boolean };
/** Pictures drawn on an upright panel: boards, screen patterns, bar railings and gate slats. */
export type SkinKind =
  "boards-horizontal" | "boards-vertical" | `screen-${ScreenPattern}` | "bars" | "slats";
export type ElevationSkin = Placed & { skin: SkinKind; colour: ElevationColour };
/** A flat band along a stretch of the outline (a parapet or an overhang), as four corners and a height range. */
export type ElevationStrip = {
  corners: [Local, Local, Local, Local];
  from: number;
  to: number;
  colour: ElevationColour;
};
/** A convex piece of the outline and how many floors stand on it (fewer under a wing). */
export type ElevationBlock = { points: Local[]; floors: number };

export type ElevationPlan = {
  /** The outline's size (its box seen from above), in metres. */
  width: number;
  depth: number;
  /** Floors above the ground floor (the N of G + N), as drawn. */
  floors: number;
  stilt: boolean;
  /** Where the body starts: on the ground, or on top of the stilts. */
  base: number;
  /** The main roof's height. */
  top: number;
  blocks: ElevationBlock[];
  /** The outline's numbered sides, in the tower's frame. */
  sides: { number: number; points: Local[]; length: number }[];
  /** The stilt floor's columns (drawn at every quality level, with the body). */
  columns: ElevationSolid[];
  solids: ElevationSolid[];
  glass: ElevationGlass[];
  /** Glass railings (see-through boxes). */
  rails: Placed[];
  skins: ElevationSkin[];
  /** Small wall lights, lit in the evening. */
  lights: Placed[];
  /** Shrubs in the roof planters: a place and a size. */
  plants: (Local & { up: number; scale: number })[];
  /** Cars parked under the stilts. */
  cars: (Local & { rotation: number; colour: number })[];
  strips: ElevationStrip[];
  compound: { wall: boolean; gate: GateKind };
  colours: {
    body: ElevationColour;
    trim: ElevationColour;
    accent: ElevationColour;
    wood: ElevationColour;
  };
};

/** Where a floor starts above the ground. */
export function floorBottom(floor: number): number {
  return floor <= 0 ? 0 : GROUND_FLOOR_HEIGHT + (floor - 1) * FLOOR_HEIGHT;
}

/** A floor's height. */
export function floorHeight(floor: number): number {
  return floor <= 0 ? GROUND_FLOOR_HEIGHT : FLOOR_HEIGHT;
}

/** The sizes of a window: its width, height and how high its sill is above the floor. */
export const WINDOW_SIZE: Record<WindowSize, { width: number; height: number; sill: number }> = {
  small: { width: 1.2, height: 1.2, sill: 0.9 },
  medium: { width: 1.5, height: 1.4, sill: 0.8 },
  large: { width: 2.1, height: 1.6, sill: 0.7 },
  tall: { width: 1.8, height: 2.4, sill: 0.1 },
};

/** The spacing of the windows on a side the description leaves out. */
export const PLAIN_WINDOW_EVERY = 3.2;
/** The most a stilt floor's columns stand apart along a side. */
export const COLUMN_EVERY = 4.5;
/** About this share of windows is lit in the evening (like the guessed towers). */
export const ELEVATION_LIT_SHARE = 0.45;
/** How far a side's parts are tested inside the wall to find out whether a wing has stopped there. */
const INSET = 0.3;

// Depths of the parts, in metres out from the wall.
const PANEL = 0.03;
const SKIN_OUT = 0.04;
const GLASS_DEPTH = 0.03;
const FRAME = 0.12;

/** The frame of a numbered side at a distance along it: the point, which way the side runs and which way is out. */
type SideFrame = { point: Spot; along: Spot; out: Spot };

function frameAt(side: OutlineSide, distance: number): SideFrame {
  let left = Math.max(distance, 0);
  for (let index = 1; index < side.points.length; index += 1) {
    const from = side.points[index - 1] ?? side.points[0];
    const to = side.points[index] ?? from;
    if (!from || !to) break;
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
    if (left <= length || index === side.points.length - 1) {
      const along: Spot = [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
      const share = Math.min(left, length);
      return {
        point: [from[0] + along[0] * share, from[1] + along[1] * share],
        along,
        // Outwards is to the right of the way round (anticlockwise outer ring, clockwise courtyard).
        out: [along[1], -along[0]],
      };
    }
    left -= length;
  }
  const only = side.points[0] ?? [0, 0];
  return { point: only, along: [1, 0], out: [0, -1] };
}

type Builder = {
  geometry: ReturnType<typeof outlineOf>;
  middle: Spot;
  floors: number;
  colours: ElevationPlan["colours"];
  random: RandomSource;
  blocks: { points: Spot[]; floors: number }[];
  plan: Pick<
    ElevationPlan,
    "columns" | "solids" | "glass" | "rails" | "skins" | "lights" | "plants"
  >;
};

/** A point of the description (across, back) in the tower's frame. */
function toLocal(builder: Builder, spot: Spot): Local {
  return { east: spot[0] - builder.middle[0], south: builder.middle[1] - spot[1] };
}

/** How many floors stand at a point of the description (0 outside the outline). */
function floorsAt(builder: Builder, spot: Spot): number {
  let most = 0;
  for (const block of builder.blocks)
    if (block.floors > most && inConvex(spot, block.points)) most = block.floors;
  return most;
}

/**
 * A part on a side: `centre` metres along it, `out` metres out from the wall to the part's near face, `up` its
 * bottom, and its size (`depth` out from the wall).
 */
function onSide(
  builder: Builder,
  frame: SideFrame,
  centre: number,
  out: number,
  up: number,
  width: number,
  height: number,
  depth: number,
): Placed {
  const reach = out + depth / 2;
  const spot: Spot = [
    frame.point[0] + frame.along[0] * centre + frame.out[0] * reach,
    frame.point[1] + frame.along[1] * centre + frame.out[1] * reach,
  ];
  const local = toLocal(builder, spot);
  // The part's front (+z) faces out of the wall: out in the tower's frame is (out across, -out back).
  return {
    east: local.east,
    south: local.south,
    up,
    turn: Math.atan2(frame.out[0], -frame.out[1]),
    width,
    height,
    depth,
  };
}

/** One side's drawing context: its frame at its start, its number, and the floor being drawn. */
type Wall = { builder: Builder; frame: SideFrame; side: number; floor: number };

/**
 * The drawing context for parts around `centre` metres along a side: on a curved side, the frame of the straight
 * piece the centre falls on, moved back along it so parts are still placed by their distance from the side's start.
 */
function wallAt(builder: Builder, side: OutlineSide, centre: number, floor: number): Wall {
  const here = frameAt(side, centre);
  return {
    builder,
    side: side.number,
    floor,
    frame: {
      ...here,
      point: [here.point[0] - here.along[0] * centre, here.point[1] - here.along[1] * centre],
    },
  };
}

function solid(
  wall: Wall,
  colour: ElevationColour,
  centre: number,
  out: number,
  up: number,
  width: number,
  height: number,
  depth: number,
) {
  wall.builder.plan.solids.push({
    ...onSide(wall.builder, wall.frame, centre, out, up, width, height, depth),
    colour,
  });
}

function skin(
  wall: Wall,
  kind: SkinKind,
  colour: ElevationColour,
  centre: number,
  out: number,
  up: number,
  width: number,
  height: number,
) {
  wall.builder.plan.skins.push({
    ...onSide(wall.builder, wall.frame, centre, out, up, width, height, 0),
    skin: kind,
    colour,
  });
}

/**
 * A window: glass with a frame of four bars in `frame` (or a sill in the trim colour without one), a middle bar on a
 * wide window, a sunshade with side returns above it, and wall lights beside it. `base` is how far out the wall it
 * sits on is (boards, a box's front).
 */
function windowAt(
  wall: Wall,
  centre: number,
  size: { width: number; height: number; sill: number },
  options: { frame?: ElevationColour | null; sunshade?: boolean; lights?: boolean; base?: number },
): void {
  const { builder } = wall;
  const base = options.base ?? 0;
  const bottom = floorBottom(wall.floor) + size.sill;
  const { width, height } = size;
  builder.plan.glass.push({
    ...onSide(builder, wall.frame, centre, base + 0.02, bottom, width, height, GLASS_DEPTH),
    side: wall.side,
    floor: wall.floor,
    lit: builder.random() < ELEVATION_LIT_SHARE,
  });
  const frame = options.frame ?? null;
  if (frame) {
    solid(wall, frame, centre, base, bottom + height, width + FRAME * 2, FRAME, FRAME);
    solid(wall, frame, centre, base, bottom - FRAME, width + FRAME * 2, FRAME, FRAME);
    solid(wall, frame, centre - width / 2 - FRAME / 2, base, bottom, FRAME, height, FRAME);
    solid(wall, frame, centre + width / 2 + FRAME / 2, base, bottom, FRAME, height, FRAME);
  } else {
    solid(wall, builder.colours.trim, centre, base, bottom - 0.06, width + 0.2, 0.06, 0.12);
  }
  if (width >= 1.4)
    solid(wall, frame ?? builder.colours.accent, centre, base + 0.03, bottom, 0.06, height, 0.03);
  if (options.sunshade) {
    const shadeUp = bottom + height + (frame ? FRAME : 0) + 0.18;
    solid(wall, builder.colours.trim, centre, base, shadeUp, width + 0.5, 0.08, 0.6);
    for (const end of [-1, 1])
      solid(
        wall,
        builder.colours.trim,
        centre + end * (width / 2 + 0.22),
        base,
        shadeUp - 0.3,
        0.06,
        0.3,
        0.6,
      );
  }
  if (options.lights) {
    for (const end of [-1, 1])
      builder.plan.lights.push(
        onSide(
          builder,
          wall.frame,
          centre + end * (width / 2 + 0.4),
          base,
          bottom + height / 2,
          0.14,
          0.28,
          0.12,
        ),
      );
  }
}

/** A window size that fits a bay `room` metres wide (narrower when needed), or null when none fits. */
function fitted(size: WindowSize, room: number) {
  const chosen = WINDOW_SIZE[size];
  const width = Math.min(chosen.width, room - 0.4);
  return width < 0.5 ? null : { ...chosen, width };
}

/** A wall panel in the bay's own colour, when it is not the body's. */
function wallColour(wall: Wall, bay: ElevationBay, centre: number, width: number): void {
  if (!bay.colour || bay.colour === wall.builder.colours.body) return;
  if (bay.part === "band" || bay.part === "screen") return;
  solid(
    wall,
    bay.colour,
    centre,
    0,
    floorBottom(wall.floor),
    width,
    floorHeight(wall.floor),
    PANEL,
  );
}

/** Wood-look boards over a bay, in tiles no wider than ~1.2 m when they run up (so the boards keep their width). */
function boards(
  wall: Wall,
  colour: ElevationColour,
  direction: "horizontal" | "vertical",
  centre: number,
  width: number,
  out: number,
  up: number,
  height: number,
): void {
  if (direction === "horizontal") {
    skin(wall, "boards-horizontal", colour, centre, out, up, width, height);
    return;
  }
  const tiles = Math.max(1, Math.round(width / 1.2));
  const tile = width / tiles;
  for (let index = 0; index < tiles; index += 1)
    skin(
      wall,
      "boards-vertical",
      colour,
      centre - width / 2 + tile * (index + 0.5),
      out,
      up,
      tile,
      height,
    );
}

/** A railing across `width` at `out`, standing on `up`. */
function railing(
  wall: Wall,
  kind: Railing,
  centre: number,
  width: number,
  out: number,
  up: number,
): void {
  const { builder } = wall;
  if (kind === "glass") {
    builder.plan.rails.push(onSide(builder, wall.frame, centre, out, up, width, 1.05, 0.04));
    return;
  }
  if (kind === "bars") {
    skin(wall, "bars", builder.colours.accent, centre, out + 0.02, up, width, 1.0);
    solid(wall, builder.colours.accent, centre, out, up + 1.0, width, 0.05, 0.06);
    return;
  }
  solid(wall, builder.colours.body, centre, out, up, width, 1.05, 0.12);
}

/** French windows in the back wall of a balcony: one, or two when the balcony is wide. */
function balconyDoors(wall: Wall, centre: number, width: number): void {
  const tall = WINDOW_SIZE.tall;
  if (width >= 4.2) {
    const door = { ...tall, width: Math.min(tall.width, width / 2 - 0.6) };
    for (const end of [-1, 1]) windowAt(wall, centre + (end * width) / 4, door, {});
    return;
  }
  const door = fitted("tall", width);
  if (door) windowAt(wall, centre, door, {});
}

/** One bay on one floor (the parts that span several floors are drawn by `groupedBay`). */
function bayOnFloor(wall: Wall, bay: ElevationBay, centre: number, width: number): void {
  const { builder } = wall;
  const { colours } = builder;
  const bottom = floorBottom(wall.floor);
  const height = floorHeight(wall.floor);
  wallColour(wall, bay, centre, width);
  switch (bay.part) {
    case "wall":
      return;
    case "band":
      solid(
        wall,
        bay.colour ?? colours.trim,
        centre,
        0,
        bottom,
        width,
        height,
        Math.max(bay.sticksOut ?? 0.15, PANEL),
      );
      return;
    case "boards": {
      const material = bay.material ?? colours.wood;
      boards(
        wall,
        material,
        bay.direction ?? "horizontal",
        centre,
        width,
        SKIN_OUT,
        bottom,
        height,
      );
      const inset = bay.window ?? "none";
      const size = inset === "none" ? null : fitted("small", width - 0.2);
      if (size)
        windowAt(wall, centre, size, {
          frame: inset === "framed" ? colours.accent : null,
          lights: bay.wallLights ?? false,
          base: SKIN_OUT,
        });
      return;
    }
    case "window": {
      const size = fitted(bay.size ?? "medium", width);
      if (size)
        windowAt(wall, centre, size, {
          frame: bay.frame ?? null,
          sunshade: bay.sunshade ?? false,
          lights: bay.wallLights ?? false,
        });
      return;
    }
    case "window-row": {
      const count = Math.max(1, Math.round(width / (bay.every ?? PLAIN_WINDOW_EVERY)));
      const slot = width / count;
      const size = fitted(bay.size ?? "medium", slot);
      if (!size) return;
      for (let index = 0; index < count; index += 1)
        windowAt(wall, centre - width / 2 + slot * (index + 0.5), size, {
          frame: bay.frame ?? null,
          sunshade: bay.sunshade ?? false,
        });
      return;
    }
    case "balcony": {
      const reach = bay.sticksOut ?? 1.2;
      const kind = bay.railing ?? "glass";
      balconyDoors(wall, centre, width - 0.4);
      if (reach > 0) {
        solid(wall, colours.trim, centre, 0, bottom, width, 0.18, reach);
        railing(wall, kind, centre, width, reach - 0.06, bottom + 0.18);
        return;
      }
      // A recessed balcony: cheeks and a head beam in the body's colour round an opening, a lip and a railing.
      const cheek = 0.18;
      for (const end of [-1, 1])
        solid(
          wall,
          colours.body,
          centre + end * (width / 2 - cheek / 2),
          0,
          bottom,
          cheek,
          height,
          0.3,
        );
      solid(wall, colours.body, centre, 0, bottom + height - 0.35, width, 0.35, 0.3);
      solid(wall, colours.trim, centre, 0, bottom, width, 0.12, 0.3);
      railing(wall, kind, centre, width - cheek * 2, 0.2, bottom + 0.12);
      return;
    }
    case "screen":
      skin(
        wall,
        `screen-${bay.pattern}`,
        bay.colour ?? colours.trim,
        centre,
        0.15,
        bottom,
        width,
        height,
      );
      return;
    case "balcony-frame":
    case "box":
      groupedBay(wall, bay, centre, width, [wall.floor]);
      return;
  }
}

/** A bay whose part spans several floors at once (a balcony frame or a box), over `floors` (in order, touching). */
function groupedBay(
  wall: Wall,
  bay: Extract<ElevationBay, { part: "balcony-frame" | "box" }>,
  centre: number,
  width: number,
  floors: number[],
): void {
  const { builder } = wall;
  const { colours } = builder;
  const first = floors[0] ?? wall.floor;
  const last = floors.at(-1) ?? first;
  const bottom = floorBottom(first);
  const top = floorBottom(last) + floorHeight(last);
  if (bay.part === "box") {
    const reach = bay.sticksOut ?? 1;
    const material = bay.material ?? colours.wood;
    const wood = WOOD_COLOURS.includes(material);
    solid(
      wall,
      wood ? colours.accent : material,
      centre,
      0,
      bottom + 0.05,
      width,
      top - bottom - 0.1,
      reach,
    );
    for (const floor of floors) {
      const floorWall = { ...wall, floor };
      const up = floorBottom(floor);
      if (wood)
        boards(
          floorWall,
          material,
          "horizontal",
          centre,
          width - 0.4,
          reach + 0.01,
          up + 0.2,
          floorHeight(floor) - 0.4,
        );
      const inset = bay.window ?? "framed";
      const size = inset === "none" ? null : fitted("medium", width - 0.8);
      if (size)
        windowAt(floorWall, centre, size, {
          frame: inset === "framed" ? colours.accent : null,
          base: reach + (wood ? 0.02 : 0),
        });
    }
    return;
  }
  const reach = bay.sticksOut ?? 1.5;
  const frameColour = bay.frameColour ?? colours.accent;
  const thick = 0.3;
  const inner = width - thick * 2;
  // The frame: a bar along the bottom and the top, and a post at each end.
  solid(wall, frameColour, centre, 0, bottom, width, thick, reach);
  solid(wall, frameColour, centre, 0, top - thick, width, thick, reach);
  for (const end of [-1, 1])
    solid(
      wall,
      frameColour,
      centre + end * (width / 2 - thick / 2),
      0,
      bottom + thick,
      thick,
      top - bottom - thick * 2,
      reach,
    );
  const screenWidth = bay.screen ? Math.min(1.4, inner / 4) : 0;
  for (const floor of floors) {
    const floorWall = { ...wall, floor };
    const up = floorBottom(floor);
    const slab = floor === first ? thick : 0.2;
    if (floor !== first) solid(wall, colours.trim, centre, 0, up, inner, 0.2, reach - 0.1);
    // The back wall is the trim colour, with a french window each side of the screen.
    const ceiling = floor === last ? thick : 0;
    solid(
      wall,
      colours.trim,
      centre,
      0,
      up + slab,
      inner,
      floorHeight(floor) - slab - ceiling,
      PANEL,
    );
    const half = (inner - screenWidth) / 2;
    for (const end of [-1, 1]) {
      const middle = centre + end * (screenWidth / 2 + half / 2);
      const door = fitted("tall", half);
      if (door) windowAt(floorWall, middle, door, { base: PANEL });
      railing(floorWall, bay.railing ?? "glass", middle, half, reach - 0.16, up + slab);
    }
    if (bay.screen)
      skin(
        floorWall,
        `screen-${bay.screen}`,
        bay.screenColour ?? colours.trim,
        centre,
        reach - 0.3,
        up + slab,
        screenWidth,
        floorHeight(floor) - slab - ceiling,
      );
  }
}

/** The row of bays a side has on a floor: the floor's own row, the "top" row on the top floor, or the side's bays. */
function rowFor(side: ElevationSide, floor: number, floors: number): ElevationBay[] {
  return (
    side.floors?.[String(floor)] ?? (floor === floors ? side.floors?.top : undefined) ?? side.bays
  );
}

/** Is the bay on this floor? Its `floors` list ("top" is the top floor), or every floor. */
function bayOn(bay: ElevationBay, floor: number, floors: number): boolean {
  return !bay.floors || bay.floors.some((one) => (one === "top" ? floors : one) === floor);
}

/** The plain row of a side the description leaves out: windows spread evenly. */
function plainRow(length: number): ElevationBay[] {
  return length < 1.2
    ? [{ part: "wall", width: length }]
    : [{ part: "window-row", width: length, every: PLAIN_WINDOW_EVERY }];
}

/** Draws every floor of one numbered side. */
function drawSide(builder: Builder, side: OutlineSide, described: ElevationSide | undefined): void {
  const groups = new Map<ElevationBay, { centre: number; width: number; floors: number[] }[]>();
  for (let floor = 1; floor <= builder.floors; floor += 1) {
    const row = described ? rowFor(described, floor, builder.floors) : plainRow(side.length);
    const total = row.reduce((sum, bay) => sum + bay.width, 0);
    // Bays that come within a little of the side's length are fitted to it exactly; shorter ones leave plain wall.
    const scale = total > side.length - 0.25 ? side.length / total : 1;
    let along = 0;
    for (const bay of row) {
      const width = bay.width * scale;
      const centre = along + width / 2;
      along += width;
      if (!bayOn(bay, floor, builder.floors)) continue;
      // A wing that stops below this floor: nothing on the wall here.
      const here = frameAt(side, centre);
      const inside: Spot = [
        here.point[0] - here.out[0] * INSET,
        here.point[1] - here.out[1] * INSET,
      ];
      if (floorsAt(builder, inside) < floor) continue;
      const placed = wallAt(builder, side, centre, floor);
      if (bay.part === "balcony-frame" || bay.part === "box") {
        const list = groups.get(bay) ?? [];
        const previous = list.at(-1);
        if (previous && previous.centre === centre && previous.floors.at(-1) === floor - 1)
          previous.floors.push(floor);
        else list.push({ centre, width, floors: [floor] });
        groups.set(bay, list);
        wallColour(placed, bay, centre, width);
        continue;
      }
      bayOnFloor(placed, bay, centre, width);
    }
  }
  for (const [bay, list] of groups) {
    if (bay.part !== "balcony-frame" && bay.part !== "box") continue;
    for (const group of list) {
      const wall = wallAt(builder, side, group.centre, group.floors[0] ?? 1);
      groupedBay(wall, bay, group.centre, group.width, group.floors);
    }
  }
}

/** The convex pieces of the outline, lowered where a wing stops lower. */
function blocksOf(
  description: ElevationDescription,
  pieces: Spot[][],
  floors: number,
): { points: Spot[]; floors: number }[] {
  let blocks = pieces.map((points) => ({ points, floors }));
  for (const wing of description.wings ?? []) {
    const lower = Math.max(floors - wing.floorsLower, 0);
    const [left, right] = wing.across;
    const [front, back] = wing.back;
    const next: { points: Spot[]; floors: number }[] = [];
    for (const block of blocks) {
      let rest = block.points;
      const cuts: [0 | 1, number, boolean][] = [
        [0, left, true],
        [0, right, false],
        [1, front, true],
        [1, back, false],
      ];
      for (const [axis, value, below] of cuts) {
        const outside = clipPiece(rest, axis, value, below);
        if (outside.length > 0) next.push({ points: outside, floors: block.floors });
        rest = clipPiece(rest, axis, value, !below);
        if (rest.length === 0) break;
      }
      if (rest.length > 0) next.push({ points: rest, floors: Math.min(block.floors, lower) });
    }
    blocks = next;
  }
  return blocks;
}

/** The mitred offset of each ring point: where a line `distance` out from both its sides meets. */
function mitres(ring: readonly Spot[]): Spot[] {
  return ring.map((point, index) => {
    const before = ring[(index + ring.length - 1) % ring.length] ?? point;
    const after = ring[(index + 1) % ring.length] ?? point;
    const normal = (from: Spot, to: Spot): Spot => {
      const length = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
      return [(to[1] - from[1]) / length, -(to[0] - from[0]) / length];
    };
    const one = normal(before, point);
    const two = normal(point, after);
    const dot = one[0] * two[0] + one[1] * two[1];
    const scale = 1 / Math.max(1 + dot, 0.2);
    return [(one[0] + two[0]) * scale, (one[1] + two[1]) * scale];
  });
}

/**
 * Bands round the roof's edge from `inner` to `outer` metres out from the outline (negative is inside), from
 * `from` to `to` metres above each stretch's own roof. Each stretch of the outline is cut where a wing changes the
 * roof's height, so the band follows the wings down.
 */
function roofBands(
  builder: Builder,
  inner: number,
  outer: number,
  from: number,
  to: number,
  colour: ElevationColour,
  strips: ElevationStrip[],
): void {
  for (const ring of builder.geometry.rings) {
    const mitred = mitres(ring);
    ring.forEach((start, index) => {
      const end = ring[(index + 1) % ring.length] ?? start;
      const startMitre = mitred[index] ?? [0, 0];
      const endMitre = mitred[(index + 1) % ring.length] ?? [0, 0];
      const length = Math.hypot(end[0] - start[0], end[1] - start[1]);
      if (length < 0.05) return;
      const out: Spot = [(end[1] - start[1]) / length, -(end[0] - start[0]) / length];
      const steps = Math.max(1, Math.ceil(length / 0.5));
      const heightAt = (share: number) => {
        const spot: Spot = [
          start[0] + (end[0] - start[0]) * share - out[0] * INSET,
          start[1] + (end[1] - start[1]) * share - out[1] * INSET,
        ];
        return floorsAt(builder, spot);
      };
      let pieceStart = 0;
      let pieceFloors = heightAt(0.5 / steps);
      for (let step = 1; step <= steps; step += 1) {
        const here = step < steps ? heightAt((step + 0.5) / steps) : -1;
        if (here === pieceFloors) continue;
        const from0 = pieceStart / steps;
        const to0 = step / steps;
        if (pieceFloors > 0) {
          const corner = (share: number, offset: number): Local => {
            const mitre = share === 0 ? startMitre : share === 1 ? endMitre : out;
            return toLocal(builder, [
              start[0] + (end[0] - start[0]) * share + mitre[0] * offset,
              start[1] + (end[1] - start[1]) * share + mitre[1] * offset,
            ]);
          };
          const roof = floorBottom(pieceFloors) + floorHeight(pieceFloors);
          strips.push({
            corners: [
              corner(from0, inner),
              corner(to0, inner),
              corner(to0, outer),
              corner(from0, outer),
            ],
            from: roof + from,
            to: roof + to,
            colour,
          });
        }
        pieceStart = step;
        pieceFloors = here;
      }
    });
  }
}

/** The middle of the largest piece of the outline (where the lobby and the roof's head room stand). */
function heart(builder: Builder): Spot {
  const largest = builder.blocks.reduce<{ points: Spot[]; floors: number } | null>(
    (best, block) =>
      best === null || signedArea(block.points) > signedArea(best.points) ? block : best,
    null,
  );
  const points = largest?.points ?? [[0, 0]];
  return [
    points.reduce((sum, point) => sum + point[0], 0) / points.length,
    points.reduce((sum, point) => sum + point[1], 0) / points.length,
  ];
}

/** The ground floor: stilt columns, cars and the lobby; or a closed ground floor with a glass entrance at the front. */
function drawGround(
  builder: Builder,
  description: ElevationDescription,
  cars: ElevationPlan["cars"],
  random: RandomSource,
): boolean {
  const stilt = description.ground?.stilt ?? true;
  const { colours } = builder;
  if (!stilt) {
    for (const side of builder.geometry.sides) {
      const front = side.number === 1;
      const count = Math.max(1, Math.round(side.length / PLAIN_WINDOW_EVERY));
      const slot = side.length / count;
      const size = fitted("large", slot);
      // The entrance: a glass door in the middle of the front.
      if (front)
        windowAt(
          wallAt(builder, side, side.length / 2, 0),
          side.length / 2,
          { width: Math.min(3, side.length - 0.6), height: 3, sill: 0 },
          { frame: colours.accent },
        );
      if (!size) continue;
      for (let index = 0; index < count; index += 1) {
        const centre = slot * (index + 0.5);
        if (front && Math.abs(centre - side.length / 2) < 2.2) continue;
        windowAt(wallAt(builder, side, centre, 0), centre, size, {});
      }
    }
    return false;
  }
  const column = 0.4;
  const place = (spot: Spot) => {
    const local = toLocal(builder, spot);
    builder.plan.columns.push({
      ...local,
      up: 0,
      turn: 0,
      width: column,
      height: GROUND_FLOOR_HEIGHT,
      depth: column,
      colour: colours.trim,
    });
  };
  for (const side of builder.geometry.sides) {
    const count = Math.max(1, Math.ceil(side.length / COLUMN_EVERY));
    for (let index = 0; index < count; index += 1) {
      // The first column of each side stands in its start corner; the others spread evenly along it.
      const distance = index === 0 ? column / 2 + 0.1 : (side.length * index) / count;
      const frame = frameAt(side, distance);
      const inward = column / 2 + 0.1;
      place([frame.point[0] - frame.out[0] * inward, frame.point[1] - frame.out[1] * inward]);
    }
  }
  const middle = heart(builder);
  if (description.ground?.lobby ?? true) {
    const { width: outlineWidth, depth: outlineDepth } = sizeOf(builder);
    const width = Math.min(4.5, outlineWidth * 0.35);
    const depth = Math.min(5, outlineDepth * 0.3);
    const local = toLocal(builder, middle);
    builder.plan.solids.push({
      ...local,
      up: 0,
      turn: 0,
      width,
      height: GROUND_FLOOR_HEIGHT - 0.05,
      depth,
      colour: colours.trim,
    });
    builder.plan.glass.push({
      east: local.east,
      south: local.south + depth / 2 + 0.02,
      up: 0,
      turn: 0,
      width: 1.6,
      height: 2.4,
      depth: GLASS_DEPTH,
      side: 0,
      floor: 0,
      lit: true,
    });
  }
  if (description.ground?.parking ?? true) {
    const { bounds } = builder.geometry;
    const spacing = 2.8;
    const front = bounds.minBack + 3;
    const lobbyClear = toLocal(builder, middle);
    for (let across = bounds.minAcross + 1.6; across <= bounds.maxAcross - 1.6; across += spacing) {
      const spot: Spot = [across, front];
      const local = toLocal(builder, spot);
      if (
        Math.abs(local.east - lobbyClear.east) < 2.6 &&
        Math.abs(local.south - lobbyClear.south) < 5
      )
        continue;
      if (!inConvexAny(builder, spot)) continue;
      cars.push({ ...local, rotation: 0, colour: Math.floor(random() * CAR_COLOURS) });
    }
  }
  return true;
}

function inConvexAny(builder: Builder, spot: Spot): boolean {
  return builder.blocks.some((block) => inConvex(spot, block.points));
}

function sizeOf(builder: Builder): { width: number; depth: number } {
  const { bounds } = builder.geometry;
  return { width: bounds.maxAcross - bounds.minAcross, depth: bounds.maxBack - bounds.minBack };
}

/** The roof: its parapet (plain, or a white overhang), planters along the front and the head room. */
function drawTop(
  builder: Builder,
  description: ElevationDescription,
  strips: ElevationStrip[],
): void {
  const { colours } = builder;
  const overhang = description.top?.parapet === "overhang";
  if (overhang) {
    roofBands(builder, 0, 0.9, -0.5, 0.12, colours.trim, strips);
    roofBands(builder, 0.7, 0.9, 0.12, 1, colours.trim, strips);
  } else {
    roofBands(builder, -0.25, 0, 0, 1, colours.body, strips);
  }
  const top = floorBottom(builder.floors) + floorHeight(builder.floors);
  const front = builder.geometry.sides[0];
  if (description.top?.terrace?.planters && front) {
    const inside = overhang ? 0.5 : 0.95;
    const length = front.length - 1.6;
    const count = Math.max(1, Math.floor(length / 1.1));
    for (let index = 0; index < count; index += 1) {
      const centre = 0.8 + (length * (index + 0.5)) / count;
      const here = frameAt(front, centre);
      if (
        floorsAt(builder, [
          here.point[0] - here.out[0] * inside,
          here.point[1] - here.out[1] * inside,
        ]) < builder.floors
      )
        continue;
      const wall = wallAt(builder, front, centre, builder.floors);
      solid(wall, colours.trim, centre, -inside - 0.3, top, length / count - 0.05, 0.55, 0.6);
      const spot = onSide(builder, wall.frame, centre, -inside - 0.3, top, 0, 0, 0.6);
      builder.plan.plants.push({ east: spot.east, south: spot.south, up: top + 0.55, scale: 0.42 });
    }
  }
  if (description.top?.headRoom ?? true) {
    const local = toLocal(builder, heart(builder));
    if (floorsAt(builder, heart(builder)) === builder.floors)
      builder.plan.solids.push({
        ...local,
        up: top,
        turn: 0,
        width: 4,
        height: 3,
        depth: 4,
        colour: colours.body,
      });
  }
}

/**
 * The building pieces of a description, for a tower of `floors` floors above the ground floor (the project's own
 * G + N). `seed` picks which windows are lit in the evening (the same seed always gives the same windows).
 */
export function planElevation(
  description: ElevationDescription,
  floors: number,
  seed = "elevation",
): ElevationPlan {
  const geometry = outlineOf(description.outline);
  const { bounds } = geometry;
  const drawn = Math.min(Math.max(Math.round(floors), 1), ELEVATION_MAX_FLOORS);
  const colours = {
    body: description.colours?.body ?? DEFAULT_COLOURS.body,
    trim: description.colours?.trim ?? DEFAULT_COLOURS.trim,
    accent: description.colours?.accent ?? DEFAULT_COLOURS.accent,
    wood: description.colours?.wood ?? DEFAULT_COLOURS.wood,
  };
  const random = seededRandom(seed);
  const builder: Builder = {
    geometry,
    middle: [(bounds.minAcross + bounds.maxAcross) / 2, (bounds.minBack + bounds.maxBack) / 2],
    floors: drawn,
    colours,
    random,
    blocks: blocksOf(description, geometry.pieces, drawn),
    plan: { columns: [], solids: [], glass: [], rails: [], skins: [], lights: [], plants: [] },
  };
  const cars: ElevationPlan["cars"] = [];
  const strips: ElevationStrip[] = [];
  const stilt = drawGround(builder, description, cars, random);
  for (const side of geometry.sides)
    drawSide(builder, side, description.sides?.[String(side.number)]);
  drawTop(builder, description, strips);
  return {
    width: bounds.maxAcross - bounds.minAcross,
    depth: bounds.maxBack - bounds.minBack,
    floors: drawn,
    stilt,
    base: stilt ? GROUND_FLOOR_HEIGHT : 0,
    top: floorBottom(drawn) + floorHeight(drawn),
    blocks: builder.blocks.map((block) => ({
      points: block.points.map((point) => toLocal(builder, point)),
      floors: block.floors,
    })),
    sides: geometry.sides.map((side) => ({
      number: side.number,
      points: side.points.map((point) => toLocal(builder, point)),
      length: side.length,
    })),
    ...builder.plan,
    cars,
    strips,
    compound: {
      wall: description.compound?.wall ?? true,
      gate: description.compound?.gate ?? "bars",
    },
    colours,
  };
}
