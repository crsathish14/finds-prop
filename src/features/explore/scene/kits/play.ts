import type { AmenityPlan } from "../../plan/amenities";
import { placeMatrix } from "../batches";
import { flatMaterial, flatMatrix } from "../site-layers";
import { DETAIL_LEVELS, type Kit } from "./kit";

/**
 * A children's play area: a soft pad with a slide tower (a platform on posts, a small roof and a stepped slide) and a
 * swing frame with two seats. Strong and normal levels.
 */
export const playKit: Kit<AmenityPlan> = {
  name: "play",
  levels: DETAIL_LEVELS,
  draw: (context, play) => {
    const { bag, batches } = context;
    const pick = context.pick;
    const east = context.east + play.east;
    const south = context.south + play.south;
    const along = play.width >= play.depth;
    /** A place `forward` metres along the area's long side and `side` across it. */
    const at = (forward: number, side: number): [number, number] =>
      along ? [east + forward, south + side] : [east + side, south + forward];
    const turn = along ? 0 : Math.PI / 2;
    const frame = bag.plain(bag.palette["play-frame"]);
    const post = bag.plain(bag.palette["board-post"]);
    batches.add(
      "play-pad",
      bag.box,
      flatMaterial(bag, "play-pad", bag.palette["play-pad"]),
      flatMatrix("play-pad", east, south, play.width - 0.6, play.depth - 0.6),
      { castShadow: false, pick },
    );
    // The slide tower at one end: four posts, a deck, a roof, and a slide stepping down beside it.
    const [towerEast, towerSouth] = at(-2.2, -0.8);
    for (const [postForward, postSide] of [
      [-0.7, -0.7],
      [-0.7, 0.7],
      [0.7, -0.7],
      [0.7, 0.7],
    ] as const) {
      const [postEast, postSouth] = along
        ? [towerEast + postForward, towerSouth + postSide]
        : [towerEast + postSide, towerSouth + postForward];
      batches.add(
        "play-post",
        bag.box,
        post,
        placeMatrix(postEast, 0, postSouth, 0, 0.12, 2.6, 0.12),
        { pick },
      );
    }
    batches.add(
      "play-deck",
      bag.box,
      frame,
      placeMatrix(towerEast, 1.4, towerSouth, turn, 1.6, 0.15, 1.6),
      { pick },
    );
    batches.add(
      "play-roof",
      bag.box,
      frame,
      placeMatrix(towerEast, 2.6, towerSouth, turn, 1.9, 0.15, 1.9),
      { pick },
    );
    for (let step = 0; step < 4; step += 1) {
      const [slideEast, slideSouth] = at(-1.1 + step * 0.55, -0.8);
      batches.add(
        "play-slide",
        bag.box,
        frame,
        placeMatrix(slideEast, 1.2 - step * 0.35, slideSouth, turn, 0.55, 0.1, 0.6),
        { pick },
      );
    }
    // The swing frame at the other end: two uprights, a top bar and two seats.
    const [swingEast, swingSouth] = at(2.2, 0.6);
    for (const side of [-1.3, 1.3]) {
      const [legEast, legSouth] = along
        ? [swingEast, swingSouth + side]
        : [swingEast + side, swingSouth];
      batches.add(
        "play-post",
        bag.box,
        post,
        placeMatrix(legEast, 0, legSouth, 0, 0.12, 2.2, 0.12),
        {
          pick,
        },
      );
    }
    batches.add(
      "play-bar",
      bag.box,
      post,
      placeMatrix(swingEast, 2.2, swingSouth, turn + Math.PI / 2, 2.8, 0.12, 0.12),
      { pick },
    );
    for (const side of [-0.55, 0.55]) {
      const [seatEast, seatSouth] = along
        ? [swingEast, swingSouth + side]
        : [swingEast + side, swingSouth];
      batches.add(
        "play-seat",
        bag.box,
        frame,
        placeMatrix(seatEast, 0.5, seatSouth, turn, 0.3, 0.06, 0.5),
        { pick },
      );
    }
  },
};
