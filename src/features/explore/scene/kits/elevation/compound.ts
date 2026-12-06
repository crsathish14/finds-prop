import { Color } from "three";
import type { SitePlan } from "../../../plan/shape";
import { placeMatrix } from "../../batches";
import { DETAIL_LEVELS, type Kit } from "../kit";
import { namedColour } from "./body";
import { skinMaterial } from "./parts";

/**
 * The compound of a described building (ADR-237), on the strong and normal levels: pillars along the front of the
 * site's own compound wall (when the description has a compound wall) and the gate's two leaves in its opening, as
 * slats, bars or solid. The wall itself is the site's (wall.ts), so every site keeps the same boundary.
 */

const WHITE = new Color(1, 1, 1);
/** How far apart the pillars stand along the front wall. */
export const PILLAR_EVERY = 3;
const GATE_HEIGHT = 1.8;

export const elevationCompoundKit: Kit<SitePlan> = {
  name: "elevation-compound",
  levels: DETAIL_LEVELS,
  draw: (context, plan) => {
    const compound = plan.towers[0]?.elevation?.compound;
    const colours = plan.towers[0]?.elevation?.colours;
    if (!compound || !colours || plan.boundary !== "wall") return;
    const { bag, batches } = context;
    const pick = { pick: context.pick };
    const front = context.south + plan.depth / 2;
    const half = plan.gate.width / 2;
    const solid = bag.plain(WHITE);
    if (compound.wall) {
      const trim = namedColour(bag, colours.trim);
      for (
        let east = -plan.width / 2 + PILLAR_EVERY;
        east < plan.width / 2 - 0.5;
        east += PILLAR_EVERY
      ) {
        if (Math.abs(east) < half + 1) continue;
        batches.add(
          "elevation-solid",
          bag.box,
          solid,
          placeMatrix(context.east + east, 0, front, 0, 0.5, 2.5, 0.5),
          { ...pick, colour: trim },
        );
      }
    }
    const accent = namedColour(bag, colours.accent);
    const leaf = half - 0.15;
    for (const side of [-1, 1]) {
      const middle = context.east + side * (half / 2);
      const matrix = placeMatrix(
        middle,
        0.1,
        front,
        0,
        leaf,
        GATE_HEIGHT,
        compound.gate === "solid" ? 0.08 : 1,
      );
      if (compound.gate === "solid") {
        batches.add("elevation-solid", bag.box, solid, matrix, { ...pick, colour: accent });
        continue;
      }
      batches.add(
        `elevation-skin-${compound.gate}`,
        bag.plane,
        skinMaterial(bag, compound.gate),
        matrix,
        { ...pick, colour: accent, castShadow: false },
      );
    }
  },
};
