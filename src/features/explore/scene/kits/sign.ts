import { FLOOR_HEIGHT, GROUND_FLOOR_HEIGHT, type TowerPlan } from "../../plan/shape";
import { placeMatrix } from "../batches";
import { SIGN_ASPECT } from "../sign";
import { DETAIL_LEVELS, type Kit } from "./kit";

/** The sign's width as a share of the tower's width, and its narrowest and widest, in metres. */
export const SIGN_SHARE = 0.85;
export const SIGN_WIDTH = { least: 9, most: 22 } as const;
/** The board stands this far above the roof, clear of the 1 m parapet. */
export const SIGN_LIFT = 1.2;
/** How far behind the roof's front edge the board stands (inside the parapet, in front of the roof top). */
const SIGN_SET_BACK = 0.6;
/** The board's frame round the name, and its thickness. */
const FRAME = 0.2;
const THICKNESS = 0.2;

/** The size of a tower's sign: a share of its width, kept between the narrowest and widest, the picture's shape. */
export function signSize(tower: Pick<TowerPlan, "width">): { width: number; height: number } {
  const width = Math.min(Math.max(tower.width * SIGN_SHARE, SIGN_WIDTH.least), SIGN_WIDTH.most);
  return { width, height: width / SIGN_ASPECT };
}

/**
 * The builder's name on a tower (plan step 7): a board on two posts standing on the front (south, gate side) edge of
 * the roof, facing the city view's camera, with the name on its face. The front face itself carries the balconies
 * and an office's fins, so the roof keeps the name in sight. One material per builder (the kitbag's `sign`, drawn
 * once per name), all of a builder's boards in one instanced part. In the evening the letters glow. An empty name
 * draws nothing. Strong and normal levels, like the roof it stands on; counts as the tower for taps.
 */
export const signKit: Kit<TowerPlan> = {
  name: "sign",
  levels: DETAIL_LEVELS,
  draw: (context, tower) => {
    const material = context.bag.sign(context.builderName ?? "");
    if (!material) return;
    const { bag, batches } = context;
    const east = context.east + tower.east;
    const south = context.south + tower.south;
    const top = GROUND_FLOOR_HEIGHT + tower.floors * FLOOR_HEIGHT;
    const { width, height } = signSize(tower);
    const pick = { pick: { ...context.pick, part: "tower" } };
    const back = south + tower.depth / 2 - SIGN_SET_BACK - THICKNESS;
    const post = bag.plain(bag.palette["board-post"]);
    for (const side of [-1, 1]) {
      batches.add(
        "sign-post",
        bag.box,
        post,
        placeMatrix(east + (side * width) / 3, top, back, 0, 0.25, SIGN_LIFT, 0.25),
        pick,
      );
    }
    batches.add(
      "sign-board",
      bag.box,
      post,
      placeMatrix(east, top + SIGN_LIFT, back, 0, width + FRAME * 2, height + FRAME * 2, THICKNESS),
      pick,
    );
    batches.add(
      "sign-face",
      bag.plane,
      material,
      placeMatrix(east, top + SIGN_LIFT + FRAME, back + THICKNESS / 2 + 0.02, 0, width, height),
      { ...pick, castShadow: false },
    );
  },
};
