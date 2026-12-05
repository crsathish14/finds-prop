import type { VillaPlan } from "../../plan/shape";
import { placeMatrix } from "../batches";
import { flatMaterial, flatMatrix } from "../site-layers";
import { carKit } from "./car";
import { shadeFootprint } from "./shade";
import { ALL_LEVELS, DETAIL_LEVELS, type Kit } from "./kit";

/**
 * A two-storey villa: walls with windows and a door, a terracotta four-sided hip roof, and (in detail) a car porch on
 * posts with a car under it, a sit-out slab at the front door and a front lawn with a low hedge.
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
    shadeFootprint(context, {
      east: villa.east,
      south: villa.south,
      width: villa.width,
      depth: villa.depth,
      turn: villa.rotation,
      height: wallHeight + 2.6,
    });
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
    // The sit-out at the front door, and the front lawn edged by a low hedge.
    const frontZ = south + facing * (villa.depth / 2 + 1);
    batches.add(
      "villa-sitout",
      bag.box,
      slab,
      placeMatrix(east - villa.width * 0.15, 0, frontZ, 0, villa.width * 0.45, 0.35, 2),
      pick,
    );
    batches.add(
      "villa-lawn",
      bag.box,
      flatMaterial(bag, "villa-lawn", bag.palette.lawn),
      flatMatrix(
        "villa-lawn",
        east - villa.width * 0.1,
        frontZ + facing * 2.4,
        villa.width * 0.7,
        2.6,
      ),
      { castShadow: false, pick: context.pick },
    );
    batches.add(
      "villa-hedge",
      bag.box,
      bag.plain(bag.palette["tree-dark"]),
      placeMatrix(
        east - villa.width * 0.1,
        0,
        frontZ + facing * 3.8,
        0,
        villa.width * 0.7,
        0.7,
        0.5,
      ),
      pick,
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
