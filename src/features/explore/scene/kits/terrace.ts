import type { TowerPlan } from "../../plan/shape";
import { FLOOR_HEIGHT, GROUND_FLOOR_HEIGHT } from "../../plan/shape";
import { placeMatrix } from "../batches";
import { DETAIL_LEVELS, type Kit } from "./kit";

/** Whether a tower's roof carries solar panels (otherwise a terrace garden): fixed by its place, so it never flickers. */
export function hasSolarRoof(tower: Pick<TowerPlan, "east" | "south" | "floors">): boolean {
  return (Math.round(Math.abs(tower.east) + Math.abs(tower.south)) + tower.floors) % 2 === 0;
}

/**
 * The roof top of a tower of flats (plan step 7): rows of solar panels on low frames, or a terrace garden of lawn and
 * shrubs, beside the lift room and tanks the roof kit draws. Strong and normal levels; counts as the tower for taps.
 */
export const terraceKit: Kit<TowerPlan> = {
  name: "terrace",
  levels: DETAIL_LEVELS,
  draw: (context, tower) => {
    if (tower.glass) return;
    const { bag, batches } = context;
    const east = context.east + tower.east;
    const south = context.south + tower.south;
    const top = GROUND_FLOOR_HEIGHT + tower.floors * FLOOR_HEIGHT;
    const pick = { pick: { ...context.pick, part: "tower" } };
    // The free half of the roof: the lift room and tanks stand on the north side.
    const areaSouth = south + tower.depth * 0.22;
    const areaWidth = tower.width * 0.8;
    const areaDepth = tower.depth * 0.4;
    if (hasSolarRoof(tower)) {
      const panel = bag.plain(bag.palette.solar, { roughness: 0.3, metalness: 0.4 });
      const rows = Math.max(Math.floor(areaDepth / 2.2), 1);
      for (let row = 0; row < rows; row += 1) {
        const along = areaSouth - areaDepth / 2 + 1.1 + row * 2.2;
        batches.add(
          "terrace-solar",
          bag.box,
          panel,
          placeMatrix(east, top + 0.5, along, 0, areaWidth, 0.08, 1.6),
          pick,
        );
      }
      return;
    }
    batches.add(
      "terrace-lawn",
      bag.box,
      bag.plain(bag.palette.lawn),
      placeMatrix(east, top, areaSouth, 0, areaWidth, 0.3, areaDepth),
      pick,
    );
    const shrub = bag.plain(bag.palette.tree);
    for (const share of [-0.35, 0, 0.35]) {
      batches.add(
        "terrace-shrub",
        bag.roundCrown,
        shrub,
        placeMatrix(east + areaWidth * share, top + 1, areaSouth, 0, 1.4, 1.2, 1.4),
        pick,
      );
    }
  },
};
