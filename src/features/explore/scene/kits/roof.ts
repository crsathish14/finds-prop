import type { TowerPlan } from "../../plan/shape";
import { FLOOR_HEIGHT, GROUND_FLOOR_HEIGHT } from "../../plan/shape";
import { placeMatrix } from "../batches";
import { DETAIL_LEVELS, type Kit } from "./kit";

/** The roof of a tower: a parapet round the edge, the lift room and two water tanks. */
export const roofKit: Kit<TowerPlan> = {
  name: "roof",
  levels: DETAIL_LEVELS,
  draw: (context, tower) => {
    const { bag, batches } = context;
    const east = context.east + tower.east;
    const south = context.south + tower.south;
    const top = GROUND_FLOOR_HEIGHT + tower.floors * FLOOR_HEIGHT;
    const parapet = bag.plain(bag.palette.roof);
    const pick = { pick: { ...context.pick, part: "tower" } };
    const edge = 0.3;
    batches.add(
      "roof-parapet",
      bag.box,
      parapet,
      placeMatrix(east, top, south - tower.depth / 2 + edge / 2, 0, tower.width, 1, edge),
      pick,
    );
    batches.add(
      "roof-parapet",
      bag.box,
      parapet,
      placeMatrix(east, top, south + tower.depth / 2 - edge / 2, 0, tower.width, 1, edge),
      pick,
    );
    batches.add(
      "roof-parapet",
      bag.box,
      parapet,
      placeMatrix(east - tower.width / 2 + edge / 2, top, south, 0, edge, 1, tower.depth),
      pick,
    );
    batches.add(
      "roof-parapet",
      bag.box,
      parapet,
      placeMatrix(east + tower.width / 2 - edge / 2, top, south, 0, edge, 1, tower.depth),
      pick,
    );
    if (tower.glass) return;
    batches.add(
      "roof-lift",
      bag.box,
      parapet,
      placeMatrix(east - tower.width * 0.18, top, south - tower.depth * 0.1, 0, 4.5, 3.4, 4.5),
      pick,
    );
    const tank = bag.plain(bag.palette.tank, { roughness: 0.5 });
    batches.add(
      "roof-tank",
      bag.cylinder,
      tank,
      placeMatrix(east + tower.width * 0.18, top, south - tower.depth * 0.18, 0, 2.2, 2, 2.2),
      pick,
    );
    batches.add(
      "roof-tank",
      bag.cylinder,
      tank,
      placeMatrix(east + tower.width * 0.32, top, south - tower.depth * 0.18, 0, 2.2, 2, 2.2),
      pick,
    );
  },
};
