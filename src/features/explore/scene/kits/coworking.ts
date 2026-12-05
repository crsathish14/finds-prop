import { FLOOR_HEIGHT, GROUND_FLOOR_HEIGHT, type LowBlockPlan } from "../../plan/shape";
import { placeMatrix } from "../batches";
import { ALL_LEVELS, type Kit } from "./kit";
import { roofKit } from "./roof";
import { shadeFootprint } from "./shade";

/** A co-working block: a low glass building of a ground floor and two floors, with a parapet. */
export const coworkingKit: Kit<LowBlockPlan> = {
  name: "coworking",
  levels: ALL_LEVELS,
  draw: (context, block) => {
    const { bag, batches, plan } = context;
    const east = context.east + block.east;
    const south = context.south + block.south;
    const height = GROUND_FLOOR_HEIGHT + block.floors * FLOOR_HEIGHT;
    batches.add(
      "cowork-body",
      bag.box,
      bag.facade("glass", plan.wallColour, plan.glassColour),
      placeMatrix(east, 0, south, 0, block.width, height, block.depth),
      { pick: context.pick },
    );
    shadeFootprint(context, {
      east: block.east,
      south: block.south,
      width: block.width,
      depth: block.depth,
      height,
    });
    roofKit.draw(context, {
      east: block.east,
      south: block.south,
      width: block.width,
      depth: block.depth,
      floors: block.floors,
      flatsPerFloor: 0,
      glass: true,
    });
  },
};
