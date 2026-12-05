import { drawsAt } from "../../../quality";
import type { TowerPlan } from "../../../plan/shape";
import { carKit } from "../car";
import { ALL_LEVELS, type Kit } from "../kit";
import { shadeFootprint } from "../shade";
import { signKit } from "../sign";
import { elevationBodyKit } from "./body";
import { elevationPartsKit } from "./parts";

/**
 * A tower drawn from its project's building description (ADR-237) instead of the guessed tower. Every quality level
 * draws its body (the outline raised to its height in its colours, the roof band, the stilts); the strong and normal
 * levels add the parts on its walls and roof, the cars under its stilts and the builder's name on its roof. With the
 * real-looking finish a soft shadow lies round its foot. The floors stay where the guessed tower's are, so tapping a
 * floor and the flight work as before.
 */
export const elevationKit: Kit<TowerPlan> = {
  name: "elevation",
  levels: ALL_LEVELS,
  draw: (context, tower) => {
    const plan = tower.elevation;
    if (!plan) return;
    const described = { ...tower, elevation: plan };
    elevationBodyKit.draw(context, described);
    if (drawsAt(elevationPartsKit.levels, context.quality))
      elevationPartsKit.draw(context, described);
    if (drawsAt(carKit.levels, context.quality))
      for (const car of plan.cars)
        carKit.draw(context, {
          east: tower.east + car.east,
          south: tower.south + car.south,
          rotation: car.rotation,
          colour: car.colour,
        });
    shadeFootprint(context, {
      east: tower.east,
      south: tower.south,
      width: plan.width - 0.6,
      depth: plan.depth - 0.6,
      height: plan.top,
    });
    if (drawsAt(signKit.levels, context.quality))
      signKit.draw(context, { ...tower, floors: plan.floors });
  },
};
