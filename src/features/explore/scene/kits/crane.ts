import type { CranePlan } from "../../plan/shape";
import { placeMatrix } from "../batches";
import { ALL_LEVELS, type Kit } from "./kit";

/** A tower crane beside a project under construction (a small detail, not a half-built building). */
export const craneKit: Kit<CranePlan> = {
  name: "crane",
  levels: ALL_LEVELS,
  draw: (context, crane) => {
    const { bag, batches } = context;
    const east = context.east + crane.east;
    const south = context.south + crane.south;
    const yellow = bag.plain(bag.palette.crane, { roughness: 0.6 });
    const pick = { pick: context.pick };
    batches.add(
      "crane-mast",
      bag.box,
      yellow,
      placeMatrix(east, 0, south, 0, 1.4, crane.height, 1.4),
      pick,
    );
    const turn = (east * 0.13) % (Math.PI * 2);
    const jib = 26;
    batches.add(
      "crane-jib",
      bag.box,
      yellow,
      placeMatrix(
        east + Math.sin(turn) * (jib / 2 - 4),
        crane.height,
        south + Math.cos(turn) * (jib / 2 - 4),
        turn,
        1,
        1,
        jib,
      ),
      pick,
    );
    batches.add(
      "crane-cab",
      bag.box,
      bag.plain(bag.palette.board),
      placeMatrix(east, crane.height - 2.2, south, turn, 2.2, 2.2, 2.2),
      pick,
    );
    batches.add(
      "crane-weight",
      bag.box,
      bag.plain(bag.palette["board-post"]),
      placeMatrix(
        east - Math.sin(turn) * 6,
        crane.height - 1.2,
        south - Math.cos(turn) * 6,
        turn,
        2,
        1.6,
        2.4,
      ),
      pick,
    );
  },
};
