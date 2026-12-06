import type { BoardPlan } from "../../plan/shape";
import { placeMatrix } from "../batches";
import { ALL_LEVELS, type Kit } from "./kit";

/** A site board on two posts at the gate of a new launch. */
export const boardKit: Kit<BoardPlan> = {
  name: "board",
  levels: ALL_LEVELS,
  draw: (context, board) => {
    const { bag, batches } = context;
    const east = context.east + board.east;
    const south = context.south + board.south;
    const post = bag.plain(bag.palette["board-post"]);
    batches.add("board-post", bag.box, post, placeMatrix(east - 2.2, 0, south, 0, 0.25, 3.4, 0.25));
    batches.add("board-post", bag.box, post, placeMatrix(east + 2.2, 0, south, 0, 0.25, 3.4, 0.25));
    batches.add(
      "board-face",
      bag.box,
      bag.plain(bag.palette.board),
      placeMatrix(east, 2.2, south, 0, 5.4, 2.4, 0.2),
      { pick: context.pick },
    );
  },
};
