import { Mesh } from "three";
import { FLOOR_HEIGHT, GROUND_FLOOR_HEIGHT, type TowerPlan } from "../../plan/shape";
import { drawsAt } from "../../quality";
import { placeMatrix } from "../batches";
import { facadeBox } from "../materials";
import { balconyKit } from "./balcony";
import { facadeKit } from "./facade";
import { ALL_LEVELS, type Kit } from "./kit";
import { roofKit } from "./roof";
import { shadeFootprint } from "./shade";
import { signKit } from "./sign";
import { terraceKit } from "./terrace";

/**
 * A tower: a glass lobby on the ground floor (G), then a body of stacked floors with the builder's facade (framed
 * windows, floor bands) or a glass curtain for an office, then its balconies, facade depth (sunshades, fins, the
 * lobby canopy), roof parts, roof top (solar panels or a terrace garden) and the builder's name on the roof's front
 * edge from their own kits. In the evening (strong devices only) some of its windows, its lobby and the name glow.
 * With the real-looking finish (strong devices only) a soft shadow lies round the lobby's foot.
 */
export const towerKit: Kit<TowerPlan> = {
  name: "tower",
  levels: ALL_LEVELS,
  draw: (context, tower) => {
    const { bag, batches, plan } = context;
    const east = context.east + tower.east;
    const south = context.south + tower.south;
    const height = tower.floors * FLOOR_HEIGHT;
    const kind = tower.glass ? "glass" : "flats";
    const facade = bag.facade(kind, plan.wallColour, plan.glassColour);
    // In the evening only the four walls glow; the roof and the underside keep the day picture (a box draws its
    // faces in the order +x, -x, +y, -y, +z, -z).
    const roof = bag.facade(kind, plan.wallColour, plan.glassColour, { lit: false });
    const faces = facade === roof ? facade : [facade, facade, roof, roof, facade, facade];
    // Each tower shifts its lit windows differently (from where it stands), so a builder's towers do not match.
    const shift = Math.round(Math.abs(east * 7 + south * 13));
    const body = new Mesh(facadeBox(tower.width, height, tower.depth, tower.floors, shift), faces);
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
    shadeFootprint(context, {
      east: tower.east,
      south: tower.south,
      width: tower.width - 0.6,
      depth: tower.depth - 0.6,
      height: GROUND_FLOOR_HEIGHT + height,
    });
    if (drawsAt(balconyKit.levels, context.quality)) balconyKit.draw(context, tower);
    if (drawsAt(facadeKit.levels, context.quality)) facadeKit.draw(context, tower);
    if (drawsAt(roofKit.levels, context.quality)) roofKit.draw(context, tower);
    if (drawsAt(terraceKit.levels, context.quality)) terraceKit.draw(context, tower);
    if (drawsAt(signKit.levels, context.quality)) signKit.draw(context, tower);
  },
};
