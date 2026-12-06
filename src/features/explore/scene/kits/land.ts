import { flatMaterial, flatMatrix } from "../site-layers";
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
      flatMaterial(bag, "land-patch", bag.palette.lawn, { roughness: 1 }),
      flatMatrix("land-patch", context.east, context.south, land.width * 0.8, land.depth * 0.8),
      { castShadow: false, pick: context.pick },
    );
  },
};
