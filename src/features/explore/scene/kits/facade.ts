import type { TowerPlan } from "../../plan/shape";
import { FLOOR_HEIGHT, GROUND_FLOOR_HEIGHT } from "../../plan/shape";
import { placeMatrix } from "../batches";
import { BAY_WIDTH } from "../materials";
import { DETAIL_LEVELS, type Kit } from "./kit";

/**
 * Facade depth of a tower of flats (plan step 7): a sunshade over the windows of every floor on the back (north) face,
 * slim fins down the west face, and a canopy on two posts over the lobby door on the front (south) face. Only drawn
 * when the camera can come close enough to see it (strong and normal levels); all of it counts as the tower for taps.
 */
export const facadeKit: Kit<TowerPlan> = {
  name: "facade",
  levels: DETAIL_LEVELS,
  draw: (context, tower) => {
    if (tower.glass) return;
    const { bag, batches } = context;
    const east = context.east + tower.east;
    const south = context.south + tower.south;
    const concrete = bag.plain(bag.palette.slab);
    const pick = { pick: { ...context.pick, part: "tower" } };
    const shadeWidth = tower.width * 0.86;
    for (let floor = 1; floor <= tower.floors; floor += 1) {
      const head = GROUND_FLOOR_HEIGHT + (floor - 1) * FLOOR_HEIGHT + FLOOR_HEIGHT * 0.78;
      batches.add(
        "facade-shade",
        bag.box,
        concrete,
        placeMatrix(east, head, south - tower.depth / 2 - 0.3, 0, shadeWidth, 0.12, 0.6),
        pick,
      );
    }
    const bodyHeight = tower.floors * FLOOR_HEIGHT;
    const fins = Math.max(Math.floor(tower.depth / (BAY_WIDTH * 2)), 1);
    for (let fin = 0; fin <= fins; fin += 1) {
      const along = -tower.depth / 2 + (tower.depth * fin) / fins;
      batches.add(
        "facade-fin",
        bag.box,
        concrete,
        placeMatrix(
          east - tower.width / 2 - 0.25,
          GROUND_FLOOR_HEIGHT,
          south + along,
          0,
          0.5,
          bodyHeight,
          0.16,
        ),
        pick,
      );
    }
    const front = south + tower.depth / 2;
    batches.add(
      "facade-canopy",
      bag.box,
      concrete,
      placeMatrix(east, GROUND_FLOOR_HEIGHT - 0.5, front + 1.6, 0, 7, 0.25, 3.2),
      pick,
    );
    const post = bag.plain(bag.palette.pillar);
    for (const side of [-1, 1]) {
      batches.add(
        "facade-post",
        bag.box,
        post,
        placeMatrix(east + side * 3.2, 0, front + 3, 0, 0.3, GROUND_FLOOR_HEIGHT - 0.5, 0.3),
        pick,
      );
    }
  },
};
