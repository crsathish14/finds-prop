import type { ExploreFloor } from "../types";
import { FLOOR_HEIGHT, GROUND_FLOOR_HEIGHT, type SitePlan, type TowerPlan } from "./shape";

/**
 * A project's floors as the scene opens them (ADR-235, plan section 2.3): the tower comes apart into its floors, the
 * floors with free flats glow, and each floor knows its counts. Units carry no tower, so the floors are shown per
 * project on its tallest tower. A given G + N wins over the floors the units name. Pure and unit tested.
 */

export type FloorState = "free" | "hold" | "sold" | "none";

export type FloorMark = {
  floor: number;
  state: FloorState;
  available: number;
  total: number;
};

/** How far the floors move apart when they open: each floor's height is multiplied by this. */
export const FLOOR_SPREAD = 1.7;
/** A floor's slab, as a share of the floor's height (the rest is the gap you see through). */
export const SLAB_SHARE = 0.72;

/** The state a floor is drawn in: free flats first, then on hold, then sold; none when no flat is known there. */
export function floorState(floor: Pick<ExploreFloor, "available" | "hold" | "sold">): FloorState {
  if (floor.available > 0) return "free";
  if (floor.hold > 0) return "hold";
  if (floor.sold > 0) return "sold";
  return "none";
}

/**
 * The top floor the project's G + N gives (`projects.floor_count`, the N), or null when it is blank and the floors
 * are guessed (ADR-235 amendment of 6 Dec 2026).
 */
export function givenTopFloor(floorCount: number | null | undefined): number | null {
  return typeof floorCount === "number" && Number.isFinite(floorCount) && floorCount > 0
    ? Math.round(floorCount)
    : null;
}

/**
 * The floors the view shows: all of them while G + N is blank; with G + N given, the floors above it are left out
 * (owner, 6 Dec 2026), so the slabs, the floor tags and their counts all agree.
 */
export function floorsWithin(
  floors: readonly ExploreFloor[],
  topFloor: number | null,
): readonly ExploreFloor[] {
  return topFloor === null ? floors : floors.filter((floor) => floor.floor <= topFloor);
}

/**
 * One mark per floor from the ground floor (0) up to the top. With the project's G + N given (`topFloor`), the top is
 * G + N, and units above it are left out. With G + N blank, the top is the drawn floors of the tower, or higher when
 * the units name a higher floor. A floor no unit names is "none".
 */
export function floorMarks(
  floors: readonly ExploreFloor[],
  drawnFloors: number,
  topFloor: number | null = null,
): FloorMark[] {
  const shown = floorsWithin(floors, topFloor);
  const byFloor = new Map(shown.map((floor) => [floor.floor, floor]));
  const highest =
    topFloor === null ? Math.max(drawnFloors, ...shown.map((floor) => floor.floor), 0) : topFloor;
  const marks: FloorMark[] = [];
  for (let floor = 0; floor <= Math.min(highest, 150); floor += 1) {
    const known = byFloor.get(floor);
    marks.push({
      floor,
      state: known ? floorState(known) : "none",
      available: known?.available ?? 0,
      total: known ? known.available + known.hold + known.sold : 0,
    });
  }
  return marks;
}

/** The tower the floors open on: the project's tallest. */
export function floorTower(plan: SitePlan): TowerPlan | null {
  return plan.towers.reduce<TowerPlan | null>(
    (best, tower) => (best === null || tower.floors > best.floors ? tower : best),
    null,
  );
}

/** Where a floor's slab starts above the ground, once opened. The ground floor (0) stands on the ground. */
export function floorBase(floor: number): number {
  if (floor <= 0) return 0;
  return (GROUND_FLOOR_HEIGHT + (floor - 1) * FLOOR_HEIGHT) * FLOOR_SPREAD;
}

/** The height of a floor's slab. */
export function slabHeight(floor: number): number {
  return (floor <= 0 ? GROUND_FLOOR_HEIGHT : FLOOR_HEIGHT) * SLAB_SHARE;
}

/** The height of the whole opened stack. */
export function stackHeight(marks: readonly FloorMark[]): number {
  const top = marks.at(-1)?.floor ?? 0;
  return floorBase(top) + slabHeight(top);
}
