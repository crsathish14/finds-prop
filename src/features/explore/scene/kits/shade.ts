import { Matrix4, Vector3 } from "three";
import { flatTop } from "../site-layers";
import { STRONG_ONLY, type KitContext } from "./kit";

/**
 * Soft corner shadows (plan step 7, the real-looking finish, strong devices only): a cheap ambient-occlusion look
 * where a building meets the ground. Light from the sky reaches the ground right at a wall's foot less than open
 * ground, so a soft dark band lies round each building's footprint, darkest at the wall and fading out over a reach
 * that grows with the building's height. It is a flat decal, not a post-process: four strips along the walls and
 * four rounded pieces round the outer corners, instanced per builder, all sharing one small picture.
 *
 * It lies just above the site's highest flat layer (scene/site-layers.ts) and writes no depth, so it shades the
 * paving, lawns and drives under it without ever fighting them, and the building itself hides the part beneath it.
 * When a builder's buildings sink to stubs, its polygon offset (stronger than any flat layer's) keeps it on top.
 */

/** The levels that draw the soft shadows; the kitbag must also have the finish. */
export const SHADE_LEVELS = STRONG_ONLY;
/** How high the soft shadow lies: just above the highest flat layer of a site. */
export const SHADE_LIFT = flatTop("entrance-drive") + 0.02;
/** How far the soft shadow reaches out from the wall, as a share of the building's height, and its limits. */
const REACH_SHARE = 0.08;
export const SHADE_REACH_MIN = 1.4;
export const SHADE_REACH_MAX = 4;

/** How far the soft shadow reaches from a building `height` metres tall. */
export function shadeReach(height: number): number {
  return Math.min(Math.max(height * REACH_SHARE, SHADE_REACH_MIN), SHADE_REACH_MAX);
}

/** A building's footprint on its site: middle (in the site's frame), size, turn and height. */
export type Footprint = {
  east: number;
  south: number;
  width: number;
  depth: number;
  turn?: number;
  height: number;
};

const turnMatrix = new Matrix4();
const pieceMatrix = new Matrix4();
const sizeMatrix = new Matrix4();
const outward = new Vector3();
const sideways = new Vector3();

/**
 * Lays the soft shadow round a building's footprint, if the level and the kitbag draw it. Its strips and corners
 * carry the site's pick, so a tap on them picks the project as a tap on its ground does.
 */
export function shadeFootprint(context: KitContext, footprint: Footprint): void {
  const { bag, batches } = context;
  if (!bag.realistic || !SHADE_LEVELS.includes(context.quality)) return;
  const reach = shadeReach(footprint.height);
  const material = bag.shade();
  const middle = new Vector3(
    context.east + footprint.east,
    SHADE_LIFT,
    context.south + footprint.south,
  );
  const options = { castShadow: false, receiveShadow: false, pick: context.pick };
  // The four sides, each turned so the piece's +x points out of that wall: east (+x), north (-z), west, south (+z).
  for (let side = 0; side < 4; side += 1) {
    const turn = (side * Math.PI) / 2;
    turnMatrix.makeRotationY((footprint.turn ?? 0) + turn);
    outward.set(1, 0, 0).applyMatrix4(turnMatrix);
    sideways.set(0, 0, 1).applyMatrix4(turnMatrix);
    // Half the building's size out along this side's direction, and its length along the wall.
    const across = side % 2 === 0 ? footprint.width : footprint.depth;
    const along = side % 2 === 0 ? footprint.depth : footprint.width;
    const wallFoot = middle.clone().addScaledVector(outward, across / 2);
    pieceMatrix.copy(turnMatrix).setPosition(wallFoot);
    sizeMatrix.makeScale(reach, 1, along);
    batches.add(
      "shade-edge",
      bag.shadeEdge,
      material,
      pieceMatrix.clone().multiply(sizeMatrix),
      options,
    );
    // The corner past this wall's end (+z of the piece): out along the wall's normal and along the wall.
    const corner = wallFoot.clone().addScaledVector(sideways, along / 2);
    pieceMatrix.copy(turnMatrix).setPosition(corner);
    sizeMatrix.makeScale(reach, 1, reach);
    batches.add(
      "shade-corner",
      bag.shadeCorner,
      material,
      pieceMatrix.clone().multiply(sizeMatrix),
      options,
    );
  }
}
