import type { SitePlan } from "../../plan/shape";
import { placeMatrix } from "../batches";
import { flatMaterial, flatMatrix } from "../site-layers";
import { DETAIL_LEVELS, type Kit } from "./kit";

/**
 * The entrance and front grounds of a walled site (plan step 7): an arch beam over the gate pillars, a security cabin
 * just inside, a paved drive in from the gate, hedges along the inside of the front wall and two benches. Plots and
 * empty land (a light fence) get none. Strong and normal levels.
 */
export const entranceKit: Kit<SitePlan> = {
  name: "entrance",
  levels: DETAIL_LEVELS,
  draw: (context, plan) => {
    if (plan.boundary === "fence") return;
    const { bag, batches, east, south } = context;
    const pick = { pick: context.pick };
    const front = south + plan.depth / 2;
    const gate = plan.gate.width / 2;
    const pillar = bag.plain(bag.palette.pillar);
    batches.add(
      "entrance-arch",
      bag.box,
      pillar,
      placeMatrix(east, 2.9, front, 0, plan.gate.width + 0.9, 0.6, 0.9),
      pick,
    );
    // The security cabin, inside the wall to the east of the gate, with a roof slab that overhangs.
    const cabinEast = east + gate + 2.2;
    const cabinSouth = front - 2;
    batches.add(
      "entrance-cabin",
      bag.box,
      bag.plain(bag.palette["wall-boundary"]),
      placeMatrix(cabinEast, 0, cabinSouth, 0, 2.2, 2.6, 2.2),
      pick,
    );
    batches.add(
      "entrance-cabin-roof",
      bag.box,
      bag.plain(bag.palette.slab),
      placeMatrix(cabinEast, 2.6, cabinSouth, 0, 2.8, 0.2, 2.8),
      pick,
    );
    const drive = Math.min(plan.depth * 0.3, 18);
    batches.add(
      "entrance-drive",
      bag.box,
      flatMaterial(bag, "entrance-drive", bag.palette.kerb),
      flatMatrix("entrance-drive", east, front - drive / 2, plan.gate.width, drive),
      { castShadow: false, pick: context.pick },
    );
    const hedge = bag.plain(bag.palette["tree-dark"]);
    const bench = bag.plain(bag.palette.deck);
    const reach = plan.width / 2 - gate - 4.5;
    if (reach < 3) return;
    for (const side of [-1, 1]) {
      const middle = east + side * (gate + 4.5 + reach / 2);
      batches.add(
        "entrance-hedge",
        bag.box,
        hedge,
        placeMatrix(middle, 0, front - 1, 0, reach, 0.9, 0.8),
        pick,
      );
      batches.add(
        "entrance-bench",
        bag.box,
        bench,
        placeMatrix(middle, 0, front - 3, 0, 1.6, 0.45, 0.5),
        pick,
      );
    }
  },
};
