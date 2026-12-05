import type { AmenityPlan } from "../../plan/amenities";
import { placeMatrix } from "../batches";
import { DETAIL_LEVELS, type Kit } from "./kit";

/** The deck around the water, in metres. */
const DECK = 2;

/** A pool with its deck and two loungers (an amenity from the project's list). Strong and normal levels. */
export const poolKit: Kit<AmenityPlan> = {
  name: "pool",
  levels: DETAIL_LEVELS,
  draw: (context, pool) => {
    const { bag, batches } = context;
    const east = context.east + pool.east;
    const south = context.south + pool.south;
    const pick = context.pick;
    batches.add(
      "pool-deck",
      bag.box,
      bag.plain(bag.palette.deck),
      placeMatrix(east, 0, south, 0, pool.width, 0.12, pool.depth),
      { castShadow: false, pick },
    );
    batches.add(
      "pool-water",
      bag.box,
      bag.plain(bag.palette.pool, { roughness: 0.1, metalness: 0.1 }),
      placeMatrix(east, 0, south, 0, pool.width - DECK * 2, 0.16, pool.depth - DECK * 2),
      { castShadow: false, pick },
    );
    // Two loungers on the deck, along the long side nearer the camera.
    const along = pool.width >= pool.depth;
    for (const offset of [-1.2, 1.2]) {
      const loungerEast = along ? east + offset : east + pool.width / 2 - DECK / 2;
      const loungerSouth = along ? south + pool.depth / 2 - DECK / 2 : south + offset;
      batches.add(
        "pool-lounger",
        bag.box,
        bag.plain(bag.palette.board),
        placeMatrix(loungerEast, 0.12, loungerSouth, along ? 0 : Math.PI / 2, 0.7, 0.3, 1.6),
        { pick },
      );
    }
  },
};
