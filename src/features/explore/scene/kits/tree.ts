import type { TreePlan } from "../../plan/shape";
import { placeMatrix } from "../batches";
import { ALL_LEVELS, type Kit } from "./kit";

/** Two kinds of tree: a round crown (icosahedron) on a trunk, and a cone. */
export const treeKit: Kit<TreePlan & { worldEast?: number; worldSouth?: number }> = {
  name: "tree",
  levels: ALL_LEVELS,
  draw: (context, tree) => {
    const { bag, batches } = context;
    const east = tree.worldEast ?? context.east + tree.east;
    const south = tree.worldSouth ?? context.south + tree.south;
    const scale = tree.scale;
    batches.add(
      "tree-trunk",
      bag.cylinder,
      bag.plain(bag.palette.trunk),
      placeMatrix(east, 0, south, 0, 0.35 * scale, 2.2 * scale, 0.35 * scale),
    );
    if (tree.kind === "round") {
      batches.add(
        "tree-round",
        bag.roundCrown,
        bag.plain(bag.palette.tree),
        placeMatrix(east, 3.4 * scale, south, east * 0.37, 1.9 * scale, 1.7 * scale, 1.9 * scale),
      );
    } else {
      batches.add(
        "tree-cone",
        bag.coneCrown,
        bag.plain(bag.palette["tree-dark"]),
        placeMatrix(east, 1.6 * scale, south, 0, 1.3 * scale, 1.5 * scale, 1.3 * scale),
      );
    }
  },
};
