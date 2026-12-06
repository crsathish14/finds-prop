import type { AmenityPlan } from "../../plan/amenities";
import { FLOOR_HEIGHT, GROUND_FLOOR_HEIGHT } from "../../plan/shape";
import { drawsAt } from "../../quality";
import { placeMatrix } from "../batches";
import { flatMaterial, flatMatrix } from "../site-layers";
import { ALL_LEVELS, DETAIL_LEVELS, type Kit } from "./kit";
import { shadeFootprint } from "./shade";

/** The clubhouse's height: a tall ground floor (the gym's hall) and one floor. */
export const CLUBHOUSE_HEIGHT = GROUND_FLOOR_HEIGHT + FLOOR_HEIGHT;

/**
 * A gym or clubhouse: a low glass block in the builder's colours, standing on its own on the grounds. The block is
 * drawn on every level (it is a building, seen from far); its roof slab with an overhang and the paved apron in front
 * only on strong and normal levels.
 */
export const clubhouseKit: Kit<AmenityPlan> = {
  name: "clubhouse",
  levels: ALL_LEVELS,
  draw: (context, club) => {
    const { bag, batches, plan } = context;
    const pick = context.pick;
    const east = context.east + club.east;
    const south = context.south + club.south;
    const width = club.width - 3;
    const depth = club.depth - 3;
    batches.add(
      "clubhouse-body",
      bag.box,
      bag.facade("glass", plan.wallColour, plan.glassColour),
      placeMatrix(east, 0, south, 0, width, CLUBHOUSE_HEIGHT, depth),
      { pick },
    );
    shadeFootprint(context, {
      east: club.east,
      south: club.south,
      width,
      depth,
      height: CLUBHOUSE_HEIGHT,
    });
    if (!drawsAt(DETAIL_LEVELS, context.quality)) return;
    batches.add(
      "clubhouse-roof",
      bag.box,
      bag.plain(bag.palette.slab),
      placeMatrix(east, CLUBHOUSE_HEIGHT, south, 0, width + 1.6, 0.35, depth + 1.6),
      { pick },
    );
    batches.add(
      "clubhouse-apron",
      bag.box,
      flatMaterial(bag, "clubhouse-apron", bag.palette.kerb),
      flatMatrix("clubhouse-apron", east, south, club.width, club.depth),
      { castShadow: false, pick },
    );
  },
};
