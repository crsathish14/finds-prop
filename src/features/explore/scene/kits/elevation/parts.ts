import {
  Color,
  DataTexture,
  DoubleSide,
  LinearFilter,
  LinearMipmapLinearFilter,
  MeshStandardMaterial,
  RGBAFormat,
} from "three";
import type { Placed, SkinKind } from "../../../plan/elevation";
import { placeMatrix } from "../../batches";
import type { Kitbag } from "../../materials";
import { DETAIL_LEVELS, type Kit } from "../kit";
import { namedColour, type DescribedTower } from "./body";
import { boardValues, maskValues, SKIN_SIZE } from "./textures";

/**
 * The parts on a described building's walls and roof (ADR-237), on the strong and normal levels (the same rule as the
 * guessed towers' balconies and roof parts): every box of the plan in its colour (window frames and sills, sunshades,
 * bands, balcony slabs and frames, boxes, planters, the lobby, the head room), window glass, glass railings, wall
 * lights, the pictured panels (wood-look boards, screens, bar railings) and the planters' shrubs. All instanced per
 * builder, and all counting as the tower for taps (they hide while its floors are open).
 *
 * In the evening (strong devices only) the windows the plan marks lit glow, as do the wall lights; with the
 * real-looking finish the glass reflects the sky (the kitbag's smooth materials do).
 */

const WHITE = new Color(1, 1, 1);
/** How strongly lit windows and wall lights glow. */
const GLOW = 1.4;

/** A panel picture's material: boards as a picture, the others as a see-through mask, tinted per copy. */
export function skinMaterial(bag: Kitbag, kind: SkinKind): MeshStandardMaterial {
  return bag.material(`elevation-skin-${kind}`, () => {
    const boards = kind === "boards-horizontal" || kind === "boards-vertical";
    const width = boards ? SKIN_SIZE.boards : SKIN_SIZE.panelWidth;
    const height = boards ? SKIN_SIZE.boards : SKIN_SIZE.panelHeight;
    const texture = bag.texture(`elevation-${kind}`, () => {
      const values = boards
        ? boardValues(kind === "boards-horizontal" ? "horizontal" : "vertical")
        : maskValues(kind);
      const made = new DataTexture(values, width, height, RGBAFormat);
      made.magFilter = LinearFilter;
      made.minFilter = LinearMipmapLinearFilter;
      made.generateMipmaps = true;
      made.anisotropy = 4;
      made.needsUpdate = true;
      return made;
    });
    return boards
      ? new MeshStandardMaterial({ color: WHITE, map: texture, roughness: 0.75 })
      : new MeshStandardMaterial({
          color: WHITE,
          alphaMap: texture,
          alphaTest: 0.5,
          side: DoubleSide,
          roughness: 0.7,
        });
  });
}

/** The glass of a builder's glass tint, and its lit copy for the evening. */
function glassMaterials(bag: Kitbag, tint: number) {
  const colour = bag.palette.glass[tint % bag.palette.glass.length] ?? bag.palette.water;
  const day = bag.plain(colour, { roughness: 0.15, metalness: 0.5 });
  const lit = bag.material(
    `elevation-glass-lit-${tint}`,
    () =>
      new MeshStandardMaterial({
        color: colour,
        emissive: bag.palette["window-lit"],
        emissiveIntensity: GLOW,
        roughness: 0.3,
      }),
  );
  return { day, lit };
}

export const elevationPartsKit: Kit<DescribedTower> = {
  name: "elevation-parts",
  levels: DETAIL_LEVELS,
  draw: (context, tower) => {
    const { bag, batches } = context;
    const plan = tower.elevation;
    const east = context.east + tower.east;
    const south = context.south + tower.south;
    const pick = { ...context.pick, part: "tower" };
    const matrix = (part: Placed, depth = part.depth) =>
      placeMatrix(
        east + part.east,
        part.up,
        south + part.south,
        part.turn,
        part.width,
        part.height,
        depth,
      );
    const solid = bag.plain(WHITE);
    for (const part of plan.solids)
      batches.add("elevation-solid", bag.box, solid, matrix(part), {
        colour: namedColour(bag, part.colour),
        pick,
      });
    const glass = glassMaterials(bag, context.plan.glassColour);
    for (const pane of plan.glass) {
      const lit = bag.evening && pane.lit;
      batches.add(
        lit
          ? `elevation-glass-lit-${context.plan.glassColour}`
          : `elevation-glass-${context.plan.glassColour}`,
        bag.box,
        lit ? glass.lit : glass.day,
        matrix(pane),
        { pick, castShadow: false },
      );
    }
    const rail = bag.plain(bag.palette.railing, { roughness: 0.1, metalness: 0.2, opacity: 0.45 });
    for (const part of plan.rails)
      batches.add("elevation-rail", bag.box, rail, matrix(part), { pick, castShadow: false });
    const light = bag.evening
      ? bag.material(
          "elevation-light-lit",
          () =>
            new MeshStandardMaterial({
              color: bag.palette.lamp,
              emissive: bag.palette["lamp-glow"],
              emissiveIntensity: GLOW,
            }),
        )
      : bag.plain(bag.palette["lamp-post"]);
    for (const part of plan.lights)
      batches.add(
        bag.evening ? "elevation-light-lit" : "elevation-light",
        bag.box,
        light,
        matrix(part),
        {
          pick,
          castShadow: false,
        },
      );
    for (const part of plan.skins)
      batches.add(
        `elevation-skin-${part.skin}`,
        bag.plane,
        skinMaterial(bag, part.skin),
        matrix(part, 1),
        {
          colour: namedColour(bag, part.colour),
          pick,
          castShadow: false,
        },
      );
    const shrub = bag.plain(bag.palette.tree);
    for (const plant of plan.plants)
      batches.add(
        "elevation-plant",
        bag.roundCrown,
        shrub,
        placeMatrix(
          east + plant.east,
          plant.up + plant.scale * 0.8,
          south + plant.south,
          0,
          plant.scale,
          plant.scale * 0.9,
          plant.scale,
        ),
        { pick },
      );
  },
};
