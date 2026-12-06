import { MeshStandardMaterial, type Color, type Matrix4 } from "three";
import { placeMatrix } from "./batches";
import type { Kitbag } from "./materials";

/**
 * The flat parts of a site (its paved floor, plots, lawns, drives, the amenities' pads and lines) in one stacking
 * order, so no two of them ever share a plane and flicker (z-fighting) as the camera moves.
 *
 * Each flat part has a layer: 0 is the site's floor; layer 1 lies on the floor; layer 2 on a layer 1 part; layer 3
 * on top of that. Parts of the same layer never overlap (the site plan keeps them apart, and a unit test checks it on
 * the samples). Every layer is a box standing on the ground, LAYER_GAP higher than the one below, and its material
 * is pulled a little towards the camera by a polygon offset that grows with the layer: the gap keeps the order at
 * normal distances, and the offset keeps it where the gap gets small, such as when a builder's buildings sink to
 * stubs (the whole group is squashed to STUB_HEIGHT) or the camera is far out. A new flat part goes in this table.
 */

/** The top of the site's paved floor, in metres. */
export const SITE_FLOOR_TOP = 0.06;
/** How much higher each layer's top is than the one below, in metres. */
export const LAYER_GAP = 0.03;

/** Every flat part (its batch name) and its layer. */
export const FLAT_PARTS = {
  "site-ground": 0,
  "land-patch": 1,
  "plot-patch": 1,
  "villa-lawn": 1,
  "clubhouse-apron": 1,
  "court-apron": 1,
  "play-pad": 1,
  "pool-deck": 1,
  "track-lane": 1,
  "site-road": 2,
  "court-surface": 2,
  "pool-water": 2,
  "track-lawn": 2,
  "court-line": 3,
  "entrance-drive": 3,
} as const;

export type FlatPart = keyof typeof FLAT_PARTS;

/** The top of a flat part, in metres above the ground. */
export function flatTop(part: FlatPart): number {
  return SITE_FLOOR_TOP + FLAT_PARTS[part] * LAYER_GAP;
}

/** A flat part's polygon offset: higher layers are pulled further towards the camera. */
export function flatOffset(part: FlatPart): { factor: number; units: number } {
  const layer = FLAT_PARTS[part];
  return { factor: 0 - layer, units: -(layer + 1) };
}

/** Where a flat part goes: a box standing on the ground, up to its layer's top, `width` by `depth`, turned. */
export function flatMatrix(
  part: FlatPart,
  east: number,
  south: number,
  width: number,
  depth: number,
  turn = 0,
): Matrix4 {
  return placeMatrix(east, 0, south, turn, width, flatTop(part), depth);
}

/**
 * The flat parts that get a fine grain with the real-looking finish (paving, plots and lawns), and how many times the
 * grain repeats across one copy of the part (its box picture spans the whole part).
 */
export const GRAINY_PARTS: Partial<Record<FlatPart, number>> = {
  "site-ground": 3,
  "land-patch": 2,
  "plot-patch": 1,
  "villa-lawn": 1,
  "track-lawn": 1,
};

/** Flat parts at most this rough (water) reflect the sky with the real-looking finish. */
const SHINY_ROUGHNESS = 0.5;

/**
 * A flat part's material: its colour with its layer's polygon offset (one shared copy per colour, layer and grain).
 * With the real-looking finish, paving, plots and lawns get a fine grain and the pool's water reflects the sky.
 */
export function flatMaterial(
  bag: Kitbag,
  part: FlatPart,
  colour: Color,
  options: { roughness?: number; metalness?: number } = {},
): MeshStandardMaterial {
  const layer = FLAT_PARTS[part];
  const roughness = options.roughness ?? 0.85;
  const metalness = options.metalness ?? 0;
  const offset = flatOffset(part);
  const grain = bag.realistic ? GRAINY_PARTS[part] : undefined;
  return bag.material(
    `site-layer-${layer}-${colour.getHexString()}-${roughness}-${metalness}-${grain ?? 0}`,
    () => {
      const made = new MeshStandardMaterial({
        color: colour,
        roughness,
        metalness,
        polygonOffset: true,
        polygonOffsetFactor: offset.factor,
        polygonOffsetUnits: offset.units,
      });
      if (grain) made.map = bag.grain(grain);
      const reflected = bag.realistic && roughness <= SHINY_ROUGHNESS ? bag.environment() : null;
      if (reflected) made.envMap = reflected;
      return made;
    },
  );
}
