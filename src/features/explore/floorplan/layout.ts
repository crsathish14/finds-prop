import {
  areaOf,
  centreOf,
  lineOf,
  onEdge,
  overlapOf,
  type Box,
  type Edge,
  type Line,
  type Point,
  type Span,
} from "./geometry";
import type { FloorFurniture, FloorLayout, FloorRoom, FloorWall } from "./schema";

/**
 * Readings of a floor layout (ADR-247) shared by the rules, the check picture, the check command and, later, the live
 * floor: a room's rectangles, its cut-outs, its dot, a piece of furniture's ground, each flat's room area.
 */

/** A room's rectangles: the main one first, then its extra parts. */
export function partsOf(room: FloorRoom): Box[] {
  return [
    { across: room.across, down: room.down },
    ...(room.extra ?? []).map((part) => ({ across: part.across, down: part.down })),
  ];
}

/** The rectangles of the rooms a room names as cut-outs (the ones that exist). */
export function holesOf(room: FloorRoom, rooms: readonly FloorRoom[]): Box[] {
  const named = new Set(room.cutouts ?? []);
  return rooms.filter((other) => other !== room && named.has(other.id)).flatMap(partsOf);
}

/** A room's ground: its rectangles less the parts its cut-outs take, in square feet. */
function roomArea(room: FloorRoom, rooms: readonly FloorRoom[]): number {
  const parts = partsOf(room);
  const holes = holesOf(room, rooms);
  const taken = parts
    .flatMap((part) => holes.map((hole) => overlapOf(part, hole)))
    .reduce((sum, shared) => sum + (shared ? areaOf(shared) : 0), 0);
  return parts.reduce((sum, part) => sum + areaOf(part), 0) - taken;
}

/** Where a room's numbered dot sits: its own `dot`, or the middle of its main rectangle. */
export function dotOf(room: FloorRoom): Point {
  return room.dot ?? centreOf({ across: room.across, down: room.down });
}

/** The numbered dots of a floor: every flat room, numbered 1, 2, 3… within its flat in the order of the list. */
export function roomDots(
  layout: FloorLayout,
): { room: string; flat: string; number: number; at: Point }[] {
  const counts = new Map<string, number>();
  return layout.rooms.flatMap((room) => {
    if (room.flat === null) return [];
    const number = (counts.get(room.flat) ?? 0) + 1;
    counts.set(room.flat, number);
    return [{ room: room.id, flat: room.flat, number, at: dotOf(room) }];
  });
}

/** The ground a piece of furniture stands on: its size, turned by its facing, round its middle. */
export function footprintOf(item: FloorFurniture): Box {
  const turned = item.facing === 90 || item.facing === 270;
  const width = turned ? item.size[1] : item.size[0];
  const depth = turned ? item.size[0] : item.size[1];
  return {
    across: [item.at[0] - width / 2, item.at[0] + width / 2],
    down: [item.at[1] - depth / 2, item.at[1] + depth / 2],
  };
}

/** A wall with its line worked out (null when the wall is not straight along one axis). */
export interface PlacedWall {
  wall: FloorWall;
  index: number;
  line: ReturnType<typeof lineOf>;
}

export function placeWalls(layout: FloorLayout): PlacedWall[] {
  return layout.walls.map((wall, index) => ({ wall, index, line: lineOf(wall) }));
}

/** How thick the walls along an edge are: the thickest wall on it, or 0 when no wall is on it (an open side). */
function wallOnEdge(walls: readonly PlacedWall[], edge: Edge | Line): number {
  let thickest = 0;
  for (const { wall, line } of walls)
    if (line && onEdge(line, edge)) thickest = Math.max(thickest, wall.thickness);
  return thickest;
}

/**
 * A rectangle's size inside its walls: its width and depth to the wall centre lines, less half of each wall's
 * thickness. This is the size a printed label gives (the clear size between the walls' faces).
 */
export function clearSize(box: Box, walls: readonly PlacedWall[]): readonly [number, number] {
  const edge = (name: Edge["name"], runs: Edge["runs"], at: number, edgeSpan: Span): Edge => ({
    name,
    runs,
    at,
    span: edgeSpan,
  });
  const top = wallOnEdge(walls, edge("top", "across", box.down[0], box.across));
  const bottom = wallOnEdge(walls, edge("bottom", "across", box.down[1], box.across));
  const left = wallOnEdge(walls, edge("left", "down", box.across[0], box.down));
  const right = wallOnEdge(walls, edge("right", "down", box.across[1], box.down));
  return [
    box.across[1] - box.across[0] - left / 2 - right / 2,
    box.down[1] - box.down[0] - top / 2 - bottom / 2,
  ];
}

/** Each flat's room area (its rooms' ground, to the wall centre lines) next to the area the builder states. */
export function flatAreas(layout: FloorLayout): {
  slot: string;
  type: string;
  stated: number;
  rooms: number;
  note: string | null;
}[] {
  return layout.flats.map((flat) => ({
    slot: flat.slot,
    type: flat.type,
    stated: flat.area,
    rooms: layout.rooms
      .filter((room) => room.flat === flat.slot)
      .reduce((sum, room) => sum + roomArea(room, layout.rooms), 0),
    note: flat.areaNote ?? null,
  }));
}
