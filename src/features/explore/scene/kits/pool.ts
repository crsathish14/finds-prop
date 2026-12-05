import type { BoxPlan } from "../../plan/shape";
import { placeMatrix } from "../batches";
import { DETAIL_LEVELS, type Kit } from "./kit";

/** A pool with its deck. */
export const poolKit: Kit<BoxPlan> = {
  name: "pool",
  levels: DETAIL_LEVELS,
  draw: (context, pool) => {
    const { bag, batches } = context;
    const east = context.east + pool.east;
    const south = context.south + pool.south;
    batches.add(
      "pool-deck",
      bag.box,
      bag.plain(bag.palette.deck),
      placeMatrix(east, 0, south, 0, pool.width + 4, 0.12, pool.depth + 4),
      { castShadow: false },
    );
    batches.add(
      "pool-water",
      bag.box,
      bag.plain(bag.palette.pool, { roughness: 0.1, metalness: 0.1 }),
      placeMatrix(east, 0, south, 0, pool.width, 0.16, pool.depth),
      { castShadow: false },
    );
  },
};
