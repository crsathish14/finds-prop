import type { AmenityPlan } from "../../plan/amenities";
import { placeMatrix } from "../batches";
import { flatMaterial, flatMatrix, flatTop } from "../site-layers";
import { DETAIL_LEVELS, type Kit } from "./kit";

/**
 * An outdoor sports court (tennis, badminton, basketball...): a green hard court with white lines and a net across
 * the middle, inside a pale apron. Strong and normal levels.
 */
export const courtKit: Kit<AmenityPlan> = {
  name: "court",
  levels: DETAIL_LEVELS,
  draw: (context, court) => {
    const { bag, batches } = context;
    const pick = context.pick;
    const east = context.east + court.east;
    const south = context.south + court.south;
    // The long side runs east-west or north-south, whichever the box allows.
    const along = court.width >= court.depth;
    const long = (along ? court.width : court.depth) - 2;
    const short = (along ? court.depth : court.width) - 2;
    const turn = along ? 0 : Math.PI / 2;
    /** A flat strip `length` by `width` at `forward` metres along the court and `side` across it. */
    const strip = (forward: number, side: number, length: number, width: number) => {
      const stripEast = along ? east + forward : east + side;
      const stripSouth = along ? south + side : south + forward;
      return flatMatrix("court-line", stripEast, stripSouth, length, width, turn);
    };
    batches.add(
      "court-apron",
      bag.box,
      flatMaterial(bag, "court-apron", bag.palette.kerb),
      flatMatrix("court-apron", east, south, court.width, court.depth),
      { castShadow: false, pick },
    );
    batches.add(
      "court-surface",
      bag.box,
      flatMaterial(bag, "court-surface", bag.palette.court),
      flatMatrix("court-surface", east, south, along ? long : short, along ? short : long),
      { castShadow: false, pick },
    );
    const line = flatMaterial(bag, "court-line", bag.palette["court-line"]);
    const lines: [number, number, number, number][] = [
      [0, -short / 2 + 0.6, long - 1.2, 0.12],
      [0, short / 2 - 0.6, long - 1.2, 0.12],
      [-long / 2 + 0.6, 0, 0.12, short - 1.2],
      [long / 2 - 0.6, 0, 0.12, short - 1.2],
      [0, 0, long - 1.2, 0.08],
    ];
    for (const [forward, side, length, width] of lines) {
      batches.add("court-line", bag.box, line, strip(forward, side, length, width), {
        castShadow: false,
        pick,
      });
    }
    // The net across the middle, on two posts.
    batches.add(
      "court-net",
      bag.box,
      bag.plain(bag.palette.railing, { opacity: 0.7 }),
      placeMatrix(east, flatTop("court-surface"), south, turn + Math.PI / 2, short - 0.6, 1, 0.05),
      { castShadow: false, pick },
    );
    for (const side of [-1, 1]) {
      const postEast = along ? east : east + side * (short / 2 - 0.3);
      const postSouth = along ? south + side * (short / 2 - 0.3) : south;
      batches.add(
        "court-post",
        bag.box,
        bag.plain(bag.palette["board-post"]),
        placeMatrix(postEast, 0, postSouth, 0, 0.12, 1.2, 0.12),
        { pick },
      );
    }
  },
};
