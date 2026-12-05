import { AdditiveBlending, Color, MeshStandardMaterial } from "three";
import type { StreetLamp } from "../../plan/lamps";
import { placeMatrix } from "../batches";
import { STRONG_ONLY, type Kit } from "./kit";

/** The lamp post's height, in metres. */
export const LAMP_HEIGHT = 7.5;
/** How far the arm reaches over the road. */
const ARM = 2.2;
/** The radius of the pool of light a lamp throws on the road. */
const POOL_RADIUS = 10;
/** The pool of light is painted after the road layers of the ground (which go up to 4). */
export const POOL_ORDER = 5;

/**
 * A street light, drawn only in the evening (strong devices only): a dark post on the kerb, an arm over the road, a
 * glowing lamp head and a soft pool of warm light on the road below it. The pool lies flat on the ground like the road
 * layers (painted after them, adding its light to what is under it), so it never flickers against the road. Nothing
 * here moves.
 */
export const lampKit: Kit<StreetLamp> = {
  name: "lamp",
  levels: STRONG_ONLY,
  draw: (context, lamp) => {
    const { bag, batches } = context;
    const { palette } = bag;
    const turn = Math.atan2(-lamp.towardSouth, lamp.towardEast);
    const metal = bag.plain(palette["lamp-post"], { roughness: 0.5, metalness: 0.4 });
    const head = bag.material(
      "lamp-head",
      () =>
        new MeshStandardMaterial({
          color: palette.lamp,
          emissive: palette.lamp,
          emissiveIntensity: 3,
          roughness: 0.4,
        }),
    );
    const pool = bag.material("lamp-pool", () => {
      const spot = bag.glowSpot();
      return new MeshStandardMaterial({
        // No colour of its own: only the glow adds light to the road under it.
        color: new Color(0, 0, 0),
        emissive: palette["lamp-glow"],
        emissiveIntensity: 0.9,
        emissiveMap: spot,
        alphaMap: spot,
        roughness: 1,
        transparent: true,
        blending: AdditiveBlending,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
      });
    });
    const quiet = { castShadow: false, receiveShadow: false };
    const at = (reach: number) => ({
      east: lamp.east + lamp.towardEast * reach,
      south: lamp.south + lamp.towardSouth * reach,
    });
    batches.add(
      "lamp-post",
      bag.cylinder,
      metal,
      placeMatrix(lamp.east, 0, lamp.south, 0, 0.28, LAMP_HEIGHT, 0.28),
      quiet,
    );
    const middle = at(ARM / 2);
    batches.add(
      "lamp-arm",
      bag.box,
      metal,
      placeMatrix(middle.east, LAMP_HEIGHT - 0.2, middle.south, turn, ARM, 0.14, 0.14),
      quiet,
    );
    const end = at(ARM);
    batches.add(
      "lamp-head",
      bag.box,
      head,
      placeMatrix(end.east, LAMP_HEIGHT - 0.5, end.south, turn, 0.9, 0.3, 0.45),
      quiet,
    );
    const below = at(ARM + 0.5);
    batches.add(
      "lamp-pool",
      bag.disc,
      pool,
      placeMatrix(below.east, 0, below.south, 0, POOL_RADIUS, 1, POOL_RADIUS),
      { ...quiet, renderOrder: POOL_ORDER },
    );
  },
};
