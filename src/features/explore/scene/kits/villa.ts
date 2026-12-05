import type { VillaPlan } from "../../plan/shape";
import { placeMatrix } from "../batches";
import { carKit } from "./car";
import { ALL_LEVELS, DETAIL_LEVELS, type Kit } from "./kit";

/**
 * A two-storey villa: walls with windows and a door, a terracotta four-sided hip roof, and (in detail) a car porch on
 * posts with a car under it.
 */
export const villaKit: Kit<VillaPlan & { index: number }> = {
  name: "villa",
  levels: ALL_LEVELS,
  draw: (context, villa) => {
    const { bag, batches, plan } = context;
    const east = context.east + villa.east;
    const south = context.south + villa.south;
    const wallHeight = 6.4;
    const pick = { pick: context.pick };
    batches.add(
      "villa-body",
      bag.box,
      bag.facade("villa", plan.wallColour, plan.glassColour),
      placeMatrix(east, 0, south, villa.rotation, villa.width, wallHeight, villa.depth),
      pick,
    );
    batches.add(
      "villa-roof",
      bag.hipRoof,
      bag.plain(bag.palette.tile, { roughness: 0.7 }),
      placeMatrix(
        east,
        wallHeight,
        south,
        villa.rotation,
        villa.width + 1.2,
        2.6,
        villa.depth + 1.2,
      ),
      pick,
    );
    if (!DETAIL_LEVELS.includes(context.quality)) return;
    // The porch sits beside the house, on the road side.
    const facing = Math.cos(villa.rotation) >= 0 ? 1 : -1;
    const porchX = east + villa.width / 2 + 1.8;
    const porchZ = south + facing * (villa.depth / 2 - 2.2);
    const slab = bag.plain(bag.palette.slab);
    batches.add(
      "villa-porch",
      bag.box,
      slab,
      placeMatrix(porchX, 2.6, porchZ, 0, 3.6, 0.2, 5),
      pick,
    );
    const post = bag.plain(bag.palette.pillar);
    batches.add(
      "villa-post",
      bag.box,
      post,
      placeMatrix(porchX + 1.6, 0, porchZ + 2.2, 0, 0.2, 2.6, 0.2),
    );
    batches.add(
      "villa-post",
      bag.box,
      post,
      placeMatrix(porchX + 1.6, 0, porchZ - 2.2, 0, 0.2, 2.6, 0.2),
    );
    if (villa.index % 3 !== 2) {
      carKit.draw(context, {
        east: porchX - context.east,
        south: porchZ - context.south,
        rotation: 0,
        colour: villa.index,
      });
    }
  },
};
