import {
  besideLine,
  bodyOf,
  covered,
  edgesOf,
  feet,
  lengthOf,
  onEdge,
  openingSpan,
  overlapOf,
  parseLabel,
  pointIn,
  sharedLength,
  shrink,
  squareFeet,
  touches,
  type Box,
  type Edge,
  type Line,
  type Point,
  type Span,
} from "./geometry";
import {
  clearSize,
  dotOf,
  flatAreas,
  footprintOf,
  holesOf,
  partsOf,
  placeWalls,
  type PlacedWall,
} from "./layout";
import {
  AREA_TOLERANCE,
  COMMON_ROOM_KINDS,
  DOORWAY_DEPTH,
  FLAT_ON_FLOOR_HEIGHT,
  FURNITURE_INTO_WALL,
  LABEL_TOLERANCE,
  MIN_DOOR_WIDTH,
  PASSABLE_OPENINGS,
  SAME_LINE,
} from "./parts";
import type { FloorFurniture, FloorLayout, FloorOpening, FloorRoom } from "./schema";

/**
 * The check rules of a floor layout (ADR-251, plan section 5), run once every field has passed the schema. Each
 * answers plain sentences that name the room, wall or piece of furniture, so the owner can find it on the check
 * picture. The rules, in the plan's order:
 *
 * 1. Every opening fits inside its wall; doors, glass doors and open sides are at least 2 ft wide.
 * 2. Rooms don't overlap, apart from a room's own parts and a declared cut-out.
 * 3. Every room has a door, a glass door or an open side; every flat has exactly one main door, on one of its rooms.
 * 4. Each labelled room's size inside its walls is within 0.75 ft of its printed label, either way round. The label
 *    wins.
 * 5. Each flat's room area is within 10% of its stated area. Less needs an `areaNote` saying why; more is always a
 *    mistake.
 * 6. Furniture stands inside its room and not in a wall, and leaves at least 2 ft of every doorway clear; dots and
 *    cameras are inside their rooms.
 * 7. Every slot, room and cut-out named anywhere exists, and each is listed once.
 */

const ROUNDED = (value: number) => String(Math.round(value * 10) / 10);
const place = (point: Point) => `${ROUNDED(point[0])}, ${ROUNDED(point[1])}`;
const spanWords = (span: Span) => `${ROUNDED(span[0])} to ${ROUNDED(span[1])}`;
const boxWords = (box: Box) => `across ${spanWords(box.across)}, down ${spanWords(box.down)}`;

function roomWords(room: FloorRoom): string {
  return `Room “${room.id}” (${room.name}${room.flat ? `, ${room.flat}` : ""})`;
}

function wallWords(placed: PlacedWall): string {
  return `Wall ${String(placed.index + 1)} (${place(placed.wall.from)} → ${place(placed.wall.to)})`;
}

function openingWords(placed: PlacedWall, index: number, opening: FloorOpening): string {
  return `${wallWords(placed)}, opening ${String(index + 1)} (${opening.kind})`;
}

function furnitureWords(item: FloorFurniture, index: number): string {
  return `Furniture ${String(index + 1)} (${item.kind} in “${item.room}”)`;
}

/** A passable opening with where it sits on its wall's line. */
interface Doorway {
  placed: PlacedWall;
  line: Line;
  index: number;
  opening: FloorOpening;
  span: Span;
}

function doorwaysOf(walls: readonly PlacedWall[]): Doorway[] {
  return walls.flatMap((placed) => {
    const { line } = placed;
    if (!line) return [];
    return placed.wall.openings.flatMap((opening, index) =>
      PASSABLE_OPENINGS.includes(opening.kind)
        ? [{ placed, line, index, opening, span: openingSpan(line, opening.at, opening.width) }]
        : [],
    );
  });
}

/** The least a doorway must share with a room's edge to lead into it. */
function enoughOf(opening: FloorOpening): number {
  return Math.min(opening.width, MIN_DOOR_WIDTH) - SAME_LINE;
}

/** Whether a doorway lies on an edge, sharing enough of it to walk through. */
function leadsThrough(doorway: Doorway, edge: Edge): boolean {
  return (
    onEdge(doorway.line, edge) && sharedLength(doorway.span, edge.span) >= enoughOf(doorway.opening)
  );
}

const OPPOSITE: Record<Edge["name"], Edge["name"]> = {
  top: "bottom",
  bottom: "top",
  left: "right",
  right: "left",
};

/** The stretches of `span` that no wall on the edge's line covers. */
function freeStretches(span: Span, edge: Edge, walls: readonly PlacedWall[]): Span[] {
  let free: Span[] = [span];
  for (const { line } of walls) {
    if (!line || line.runs !== edge.runs || Math.abs(line.at - edge.at) > SAME_LINE) continue;
    free = free.flatMap((piece): Span[] => {
      const start = Math.max(piece[0], line.span[0]);
      const end = Math.min(piece[1], line.span[1]);
      if (end <= start) return [piece];
      const left: Span[] = [];
      if (start > piece[0]) left.push([piece[0], start]);
      if (end < piece[1]) left.push([end, piece[1]]);
      return left;
    });
  }
  return free;
}

/** Whether an edge of a room is open (no wall) to another room along at least a door's width. */
function openTo(
  edge: Edge,
  room: FloorRoom,
  rooms: readonly FloorRoom[],
  walls: readonly PlacedWall[],
): boolean {
  for (const other of rooms) {
    if (other === room || other.id === room.id) continue;
    for (const part of partsOf(other)) {
      for (const facing of edgesOf(part)) {
        if (facing.name !== OPPOSITE[edge.name] || Math.abs(facing.at - edge.at) > SAME_LINE)
          continue;
        const shared: Span = [
          Math.max(edge.span[0], facing.span[0]),
          Math.min(edge.span[1], facing.span[1]),
        ];
        if (lengthOf(shared) < MIN_DOOR_WIDTH - SAME_LINE) continue;
        if (
          freeStretches(shared, edge, walls).some(
            (stretch) => lengthOf(stretch) >= MIN_DOOR_WIDTH - SAME_LINE,
          )
        )
          return true;
      }
    }
  }
  return false;
}

/** Rule 7, and the floor's own fields: names that must exist and be listed once. */
function nameProblems(layout: FloorLayout, walls: readonly PlacedWall[]): string[] {
  const problems: string[] = [];
  const floors = new Set<number>();
  for (const floor of layout.floors) {
    if (floors.has(floor)) problems.push(`Floor ${String(floor)} is listed twice in “floors”.`);
    floors.add(floor);
  }
  if (layout.doorHeight >= layout.ceilingHeight)
    problems.push(
      `The door height (${feet(layout.doorHeight)}) must be lower than the ceiling (${feet(layout.ceilingHeight)}).`,
    );
  const slots = new Set<string>();
  for (const flat of layout.flats) {
    if (slots.has(flat.slot))
      problems.push(`Flat “${flat.slot}” is listed twice; list each slot once.`);
    slots.add(flat.slot);
  }
  const slotList = [...slots].join(", ");
  const ids = new Set<string>();
  for (const room of layout.rooms) {
    if (ids.has(room.id))
      problems.push(
        `Room “${room.id}” is listed twice. Each room is listed once; an L-shaped room is one room with “extra” parts.`,
      );
    ids.add(room.id);
    if (room.flat !== null && !slots.has(room.flat))
      problems.push(`${roomWords(room)}: flat “${room.flat}” is not in “flats” (${slotList}).`);
    if (room.flat !== null && COMMON_ROOM_KINDS.includes(room.kind))
      problems.push(
        `${roomWords(room)}: a room of kind “${room.kind}” belongs to the building, so its “flat” is null.`,
      );
    for (const cutout of room.cutouts ?? []) {
      if (cutout === room.id)
        problems.push(`${roomWords(room)}: a room cannot be its own cut-out.`);
    }
  }
  for (const room of layout.rooms)
    for (const cutout of room.cutouts ?? [])
      if (cutout !== room.id && !ids.has(cutout))
        problems.push(`${roomWords(room)}: its cut-out “${cutout}” is not a room.`);
  for (const flat of layout.flats)
    if (!layout.rooms.some((room) => room.flat === flat.slot))
      problems.push(`Flat “${flat.slot}” has no rooms.`);
  for (const placed of walls)
    placed.wall.openings.forEach((opening, index) => {
      if (opening.kind === "main-door" && !slots.has(opening.flat))
        problems.push(
          `${openingWords(placed, index, opening)}: the main door's flat “${opening.flat}” is not in “flats” (${slotList}).`,
        );
    });
  layout.furniture.forEach((item, index) => {
    if (!ids.has(item.room))
      problems.push(`${furnitureWords(item, index)}: there is no room “${item.room}”.`);
  });
  return problems;
}

/** Rule 1: walls run along one axis, and every opening fits inside its wall. */
function wallProblems(layout: FloorLayout, walls: readonly PlacedWall[]): string[] {
  const problems: string[] = [];
  for (const placed of walls) {
    const { wall, line } = placed;
    const words = wallWords(placed);
    if (!line) {
      problems.push(
        `${words}: a wall runs straight across or straight down the page, so its two ends share their across number or their down number.`,
      );
      continue;
    }
    if (wall.kind === "parapet" && wall.height === undefined)
      problems.push(`${words}: a parapet needs its “height”.`);
    if (wall.kind === "wall" && wall.height !== undefined)
      problems.push(`${words}: only a parapet has a “height”; a full wall goes up to the ceiling.`);
    if (wall.height !== undefined && wall.height >= layout.ceilingHeight)
      problems.push(
        `${words}: a parapet must be lower than the ceiling (${feet(layout.ceilingHeight)}).`,
      );
    const spans: { span: Span; index: number }[] = [];
    wall.openings.forEach((opening, index) => {
      const said = openingWords(placed, index, opening);
      const end = opening.at + opening.width;
      if (end > line.length + SAME_LINE)
        problems.push(
          `${said}: it runs from ${feet(opening.at)} to ${feet(end)} along the wall, but the wall is ${feet(line.length)} long.`,
        );
      if (PASSABLE_OPENINGS.includes(opening.kind) && opening.width < MIN_DOOR_WIDTH)
        problems.push(
          `${said}: it is ${feet(opening.width)} wide; a door, glass door or open side is at least ${feet(MIN_DOOR_WIDTH)} wide.`,
        );
      if (wall.kind === "parapet" && opening.kind !== "open")
        problems.push(`${said}: a parapet can only have “open” gaps.`);
      if (opening.kind === "window" || opening.kind === "ventilator") {
        if (opening.sill + opening.height > layout.ceilingHeight)
          problems.push(
            `${said}: its top (sill ${feet(opening.sill)} + height ${feet(opening.height)}) is above the ceiling (${feet(layout.ceilingHeight)}).`,
          );
      } else if (opening.height !== undefined && opening.height > layout.ceilingHeight)
        problems.push(
          `${said}: it is ${feet(opening.height)} high, above the ceiling (${feet(layout.ceilingHeight)}).`,
        );
      spans.push({ span: openingSpan(line, opening.at, opening.width), index });
    });
    spans.sort((first, second) => first.span[0] - second.span[0]);
    for (let index = 1; index < spans.length; index += 1) {
      const before = spans[index - 1];
      const after = spans[index];
      if (before && after && sharedLength(before.span, after.span) > SAME_LINE)
        problems.push(
          `${words}: openings ${String(Math.min(before.index, after.index) + 1)} and ${String(Math.max(before.index, after.index) + 1)} overlap.`,
        );
    }
  }
  return problems;
}

/** Rule 2: rooms don't overlap, apart from a room's own parts and a declared cut-out. */
function overlapProblems(layout: FloorLayout): string[] {
  const problems: string[] = [];
  const { rooms } = layout;
  for (const room of rooms) {
    const parts = partsOf(room);
    for (let first = 0; first < parts.length; first += 1)
      for (let second = first + 1; second < parts.length; second += 1) {
        const one = parts[first];
        const other = parts[second];
        if (one && other && overlapOf(one, other))
          problems.push(
            `${roomWords(room)}: its parts overlap. The parts of an L-shaped room touch along an edge.`,
          );
      }
    parts.slice(1).forEach((part, index) => {
      if (!parts.slice(0, index + 1).some((earlier) => touches(part, earlier)))
        problems.push(
          `${roomWords(room)}: extra part ${String(index + 1)} does not touch the rest of the room.`,
        );
    });
  }
  for (let first = 0; first < rooms.length; first += 1) {
    const one = rooms[first];
    if (!one) continue;
    for (let second = first + 1; second < rooms.length; second += 1) {
      const other = rooms[second];
      if (!other || one.id === other.id) continue;
      if ((one.cutouts ?? []).includes(other.id) || (other.cutouts ?? []).includes(one.id))
        continue;
      const shared = partsOf(one)
        .flatMap((part) => partsOf(other).map((otherPart) => overlapOf(part, otherPart)))
        .find((box): box is Box => box !== null);
      if (shared)
        problems.push(
          `Rooms “${one.id}” and “${other.id}” overlap (${boxWords(shared)}). Move a wall; or, if one sits inside the other's corner and the other's label includes it, name it in the other's “cutouts”.`,
        );
    }
  }
  for (const room of rooms)
    for (const cutout of room.cutouts ?? []) {
      const inside = rooms.find((other) => other.id === cutout && other !== room);
      if (!inside) continue;
      if (!partsOf(inside).every((part) => covered(part, partsOf(room))))
        problems.push(
          `${roomWords(inside)} is a cut-out of “${room.id}” but does not lie inside it.`,
        );
    }
  return problems;
}

/** Rule 3: a way into every room, and exactly one main door for every flat. */
function doorProblems(layout: FloorLayout, walls: readonly PlacedWall[]): string[] {
  const problems: string[] = [];
  const doorways = doorwaysOf(walls);
  for (const room of layout.rooms) {
    const edges = partsOf(room).flatMap(edgesOf);
    const reached = edges.some(
      (edge) =>
        doorways.some((doorway) => leadsThrough(doorway, edge)) ||
        openTo(edge, room, layout.rooms, walls),
    );
    if (!reached)
      problems.push(
        `${roomWords(room)}: no door, glass door or open side leads into it. Add the door from the plan, or leave the open side without a wall.`,
      );
  }
  for (const flat of layout.flats) {
    const mains = doorways.filter(
      (doorway) => doorway.opening.kind === "main-door" && doorway.opening.flat === flat.slot,
    );
    if (mains.length === 0)
      problems.push(
        `Flat “${flat.slot}” has no main door. Give the door from the lobby "kind": "main-door" and "flat": "${flat.slot}".`,
      );
    if (mains.length > 1)
      problems.push(`Flat “${flat.slot}” has ${String(mains.length)} main doors; a flat has one.`);
    for (const main of mains) {
      const own = layout.rooms
        .filter((room) => room.flat === flat.slot)
        .flatMap(partsOf)
        .flatMap(edgesOf);
      if (!own.some((edge) => leadsThrough(main, edge)))
        problems.push(
          `${openingWords(main.placed, main.index, main.opening)}: the main door of ${flat.slot} is not on a wall of any ${flat.slot} room.`,
        );
    }
  }
  return problems;
}

/** Rule 4: each labelled room's size inside its walls is within 0.75 ft of its label. The label wins. */
function labelProblems(layout: FloorLayout, walls: readonly PlacedWall[]): string[] {
  const problems: string[] = [];
  for (const room of layout.rooms) {
    if (room.label === undefined || room.label.trim() === "") continue;
    const printed = parseLabel(room.label);
    if (!printed) {
      problems.push(
        `${roomWords(room)}: the label “${room.label}” is not a size. Write it as printed, such as 9'4.5" x 7'6".`,
      );
      continue;
    }
    const [width, depth] = clearSize({ across: room.across, down: room.down }, walls);
    const [first, second] = printed;
    const straight = Math.max(Math.abs(width - first), Math.abs(depth - second));
    const turned = Math.max(Math.abs(width - second), Math.abs(depth - first));
    if (Math.min(straight, turned) > LABEL_TOLERANCE + 1e-9) {
      const which = room.extra && room.extra.length > 0 ? "its main rectangle" : "it";
      problems.push(
        `${roomWords(room)}: inside its walls ${which} is drawn ${feet(width)} × ${feet(depth)}, but its label ${room.label} is ${feet(first)} × ${feet(second)}. The label wins: move its walls so each side is within ${String(LABEL_TOLERANCE)} ft of the label.`,
      );
    }
  }
  return problems;
}

/** Rule 5: each flat's room area against its stated area. */
function areaProblems(layout: FloorLayout): string[] {
  const problems: string[] = [];
  for (const flat of flatAreas(layout)) {
    if (flat.rooms <= 0) continue;
    const share = Math.round(Math.abs(flat.rooms / flat.stated - 1) * 100);
    if (flat.rooms > flat.stated * (1 + AREA_TOLERANCE))
      problems.push(
        `Flat “${flat.slot}”: its rooms add up to ${squareFeet(flat.rooms)}, ${String(share)}% more than its stated ${squareFeet(flat.stated)}. The rooms cannot be bigger than the flat: check the walls and the stated area.`,
      );
    else if (flat.rooms < flat.stated * (1 - AREA_TOLERANCE) && flat.note === null)
      problems.push(
        `Flat “${flat.slot}”: its rooms add up to ${squareFeet(flat.rooms)}, ${String(share)}% less than its stated ${squareFeet(flat.stated)}. Check the drawing, or add an “areaNote” that says why (for example, the stated area is the saleable area, which includes the walls and a share of the lobby, stairs and lift).`,
      );
  }
  return problems;
}

/** Rule 6: furniture inside its room, out of the walls and the doorways; dots and cameras inside their rooms. */
function placementProblems(layout: FloorLayout, walls: readonly PlacedWall[]): string[] {
  const problems: string[] = [];
  const rooms = new Map(layout.rooms.map((room) => [room.id, room]));
  const doorways = doorwaysOf(walls);
  layout.furniture.forEach((item, index) => {
    const room = rooms.get(item.room);
    if (!room) return;
    const said = furnitureWords(item, index);
    const ground = footprintOf(item);
    if (!covered(ground, partsOf(room), holesOf(room, layout.rooms)))
      problems.push(`${said}: it does not stand inside its room (it covers ${boxWords(ground)}).`);
    const wall = walls.find(
      (placed) =>
        placed.line &&
        overlapOf(shrink(ground, FURNITURE_INTO_WALL), bodyOf(placed.line, placed.wall.thickness)),
    );
    if (wall) problems.push(`${said}: it runs into ${wallWords(wall)}.`);
    if (item.height >= layout.ceilingHeight)
      problems.push(`${said}: it is taller than the ceiling (${feet(layout.ceilingHeight)}).`);
  });
  for (const doorway of doorways) {
    const zone = besideLine(
      doorway.line,
      doorway.span,
      doorway.placed.wall.thickness,
      DOORWAY_DEPTH,
    );
    const blockers = layout.furniture
      .map((item, index) => ({ item, index, ground: footprintOf(item) }))
      .filter(({ item, ground }) => item.height > FLAT_ON_FLOOR_HEIGHT && overlapOf(ground, zone));
    if (blockers.length === 0) continue;
    let free: Span[] = [doorway.span];
    for (const { ground } of blockers) {
      const taken = doorway.line.runs === "across" ? ground.across : ground.down;
      free = free.flatMap((piece): Span[] => {
        const start = Math.max(piece[0], taken[0]);
        const end = Math.min(piece[1], taken[1]);
        if (end <= start) return [piece];
        return [
          [piece[0], start],
          [end, piece[1]],
        ];
      });
    }
    const widest = Math.max(0, ...free.map(lengthOf));
    if (widest < enoughOf(doorway.opening))
      problems.push(
        `${openingWords(doorway.placed, doorway.index, doorway.opening)}: ${blockers.map(({ item, index }) => furnitureWords(item, index)).join(" and ")} ${blockers.length === 1 ? "leaves" : "leave"} only ${feet(widest)} of it clear. Keep at least ${feet(Math.min(doorway.opening.width, MIN_DOOR_WIDTH))} of a doorway free, ${feet(DOORWAY_DEPTH)} out on each side of the wall.`,
      );
  }
  for (const room of layout.rooms) {
    const parts = partsOf(room);
    const holes = holesOf(room, layout.rooms);
    if (room.dot && !pointIn(room.dot, parts, holes))
      problems.push(`${roomWords(room)}: its “dot” (${place(room.dot)}) is outside the room.`);
    else if (!room.dot && room.flat !== null && !pointIn(dotOf(room), parts, holes))
      problems.push(
        `${roomWords(room)}: the middle of its main rectangle is in a cut-out, so give the room a “dot” inside it.`,
      );
    (room.cameras ?? []).forEach((camera, index) => {
      const said = `${roomWords(room)}, camera ${String(index + 1)}`;
      if (!pointIn(camera.at, parts, holes))
        problems.push(`${said}: it stands outside the room (${place(camera.at)}).`);
      if (camera.at[0] === camera.lookAt[0] && camera.at[1] === camera.lookAt[1])
        problems.push(`${said}: it looks at the point it stands on.`);
      if (camera.height !== undefined && camera.height >= layout.ceilingHeight)
        problems.push(`${said}: it is above the ceiling.`);
    });
  }
  return problems;
}

/** Every problem of a layout whose fields have passed the schema, in the order of the rules. */
export function layoutProblems(layout: FloorLayout): string[] {
  const walls = placeWalls(layout);
  const named = nameProblems(layout, walls);
  return [
    ...named,
    ...wallProblems(layout, walls),
    ...overlapProblems(layout),
    ...doorProblems(layout, walls),
    ...labelProblems(layout, walls),
    ...areaProblems(layout),
    ...placementProblems(layout, walls),
  ];
}
