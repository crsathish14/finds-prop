import type { TowerPlan } from "../../plan/shape";
import { FLOOR_HEIGHT, GROUND_FLOOR_HEIGHT } from "../../plan/shape";
import { placeMatrix } from "../batches";
import { DETAIL_LEVELS, type Kit } from "./kit";

/**
 * Balconies of a tower of flats: on every floor a slab with a glass railing across most of the front (south) face,
 * and a smaller one on the east side.
 */
export const balconyKit: Kit<TowerPlan> = {
  name: "balcony",
  levels: DETAIL_LEVELS,
  draw: (context, tower) => {
    if (tower.glass) return;
    const { bag, batches } = context;
    const east = context.east + tower.east;
    const south = context.south + tower.south;
    const slab = bag.plain(bag.palette.slab);
    const glass = bag.plain(bag.palette.railing, { roughness: 0.1, metalness: 0.2, opacity: 0.45 });
    const frontWidth = tower.width * 0.62;
    const sideDepth = tower.depth * 0.45;
    for (let floor = 1; floor <= tower.floors; floor += 1) {
      const up = GROUND_FLOOR_HEIGHT + (floor - 1) * FLOOR_HEIGHT;
      batches.add(
        "balcony-slab",
        bag.box,
        slab,
        placeMatrix(east, up, south + tower.depth / 2 + 0.7, 0, frontWidth, 0.18, 1.4),
        { pick: { ...context.pick, part: "tower" } },
      );
      batches.add(
        "balcony-rail",
        bag.box,
        glass,
        placeMatrix(east, up + 0.18, south + tower.depth / 2 + 1.35, 0, frontWidth, 1.05, 0.06),
        { castShadow: false },
      );
      batches.add(
        "balcony-slab",
        bag.box,
        slab,
        placeMatrix(
          east + tower.width / 2 + 0.6,
          up,
          south - tower.depth * 0.15,
          0,
          1.2,
          0.18,
          sideDepth,
        ),
        { pick: { ...context.pick, part: "tower" } },
      );
      batches.add(
        "balcony-rail",
        bag.box,
        glass,
        placeMatrix(
          east + tower.width / 2 + 1.17,
          up + 0.18,
          south - tower.depth * 0.15,
          0,
          0.06,
          1.05,
          sideDepth,
        ),
        { castShadow: false },
      );
    }
  },
};
