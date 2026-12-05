import { Mesh } from "three";
import { FLOOR_HEIGHT, GROUND_FLOOR_HEIGHT, type TowerPlan } from "../../plan/shape";
import { drawsAt } from "../../quality";
import { placeMatrix } from "../batches";
import { facadeBox } from "../materials";
import { balconyKit } from "./balcony";
import { facadeKit } from "./facade";
import { ALL_LEVELS, type Kit } from "./kit";
import { roofKit } from "./roof";
import { terraceKit } from "./terrace";

/**
 * A tower: a glass lobby on the ground floor (G), then a body of stacked floors with the builder's facade (framed
 * windows, floor bands) or a glass curtain for an office, then its balconies, facade depth (sunshades, fins, the
 * lobby canopy), roof parts and roof top (solar panels or a terrace garden) from their own kits.
 */
export const towerKit: Kit<TowerPlan> = {
  name: "tower",
  levels: ALL_LEVELS,
  draw: (context, tower) => {
    const { bag, batches, plan } = context;
    const east = context.east + tower.east;
    const south = context.south + tower.south;
    const height = tower.floors * FLOOR_HEIGHT;
    const facade = bag.facade(tower.glass ? "glass" : "flats", plan.wallColour, plan.glassColour);
    const body = new Mesh(facadeBox(tower.width, height, tower.depth, tower.floors), facade);
    body.position.set(east, GROUND_FLOOR_HEIGHT, south);
    body.castShadow = context.shadows;
    body.receiveShadow = context.shadows;
    body.userData.pick = { ...context.pick, part: "tower" };
    context.group.add(body);
    context.towerMeshes.push(body);
    batches.add(
      "tower-lobby",
      bag.box,
      bag.facade("lobby", plan.wallColour, plan.glassColour),
      placeMatrix(east, 0, south, 0, tower.width - 0.6, GROUND_FLOOR_HEIGHT, tower.depth - 0.6),
      { pick: { ...context.pick, part: "tower" } },
    );
    if (drawsAt(balconyKit.levels, context.quality)) balconyKit.draw(context, tower);
    if (drawsAt(facadeKit.levels, context.quality)) facadeKit.draw(context, tower);
    if (drawsAt(roofKit.levels, context.quality)) roofKit.draw(context, tower);
    if (drawsAt(terraceKit.levels, context.quality)) terraceKit.draw(context, tower);
  },
};
