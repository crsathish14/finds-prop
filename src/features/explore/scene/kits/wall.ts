import type { SitePlan } from "../../plan/shape";
import { placeMatrix } from "../batches";
import { flatMaterial, flatMatrix } from "../site-layers";
import { ALL_LEVELS, type Kit } from "./kit";

/**
 * The site's boundary: a compound wall with gate pillars (towers, villas, offices) or a low fence (plots, empty land),
 * open at the gate in the middle of the south side; and the paved site inside.
 */
export const wallKit: Kit<SitePlan> = {
  name: "wall",
  levels: ALL_LEVELS,
  draw: (context, plan) => {
    const { bag, batches, east: east, south: south } = context;
    const fence = plan.boundary === "fence";
    const height = fence ? 1.1 : 2.2;
    const thick = fence ? 0.15 : 0.35;
    const material = fence ? bag.plain(bag.palette.fence) : bag.plain(bag.palette["wall-boundary"]);
    const name = fence ? "boundary-fence" : "boundary-wall";
    const halfWidth = plan.width / 2;
    const halfDepth = plan.depth / 2;
    const gate = plan.gate.width / 2;
    const options = { pick: context.pick };
    // Ground of the site.
    batches.add(
      "site-ground",
      bag.box,
      flatMaterial(
        bag,
        "site-ground",
        plan.kind === "vacant_land" ? bag.palette["land-dark"] : bag.palette.site,
      ),
      flatMatrix("site-ground", east, south, plan.width, plan.depth),
      { castShadow: false, pick: context.pick },
    );
    batches.add(
      name,
      bag.box,
      material,
      placeMatrix(east, 0, south - halfDepth, 0, plan.width, height, thick),
      options,
    );
    batches.add(
      name,
      bag.box,
      material,
      placeMatrix(east - halfWidth, 0, south, 0, thick, height, plan.depth),
      options,
    );
    batches.add(
      name,
      bag.box,
      material,
      placeMatrix(east + halfWidth, 0, south, 0, thick, height, plan.depth),
      options,
    );
    const side = halfWidth - gate;
    batches.add(
      name,
      bag.box,
      material,
      placeMatrix(east - gate - side / 2, 0, south + halfDepth, 0, side, height, thick),
      options,
    );
    batches.add(
      name,
      bag.box,
      material,
      placeMatrix(east + gate + side / 2, 0, south + halfDepth, 0, side, height, thick),
      options,
    );
    if (!fence) {
      const pillar = bag.plain(bag.palette.pillar);
      batches.add(
        "gate-pillar",
        bag.box,
        pillar,
        placeMatrix(east - gate, 0, south + halfDepth, 0, 0.9, 2.9, 0.9),
        options,
      );
      batches.add(
        "gate-pillar",
        bag.box,
        pillar,
        placeMatrix(east + gate, 0, south + halfDepth, 0, 0.9, 2.9, 0.9),
        options,
      );
    }
  },
};
