import { placeMatrix } from "../batches";
import { ALL_LEVELS, type Kit } from "./kit";

/** Empty land for sale: a rough patch inside the fence (the fence and trees come from their own kits). */
export const landKit: Kit<{ width: number; depth: number }> = {
  name: "land",
  levels: ALL_LEVELS,
  draw: (context, land) => {
    const { bag, batches } = context;
    batches.add(
      "land-patch",
      bag.box,
      bag.plain(bag.palette.lawn, { roughness: 1 }),
      placeMatrix(context.east, 0.05, context.south, 0, land.width * 0.8, 0.04, land.depth * 0.8),
      { castShadow: false, pick: context.pick },
    );
  },
};
