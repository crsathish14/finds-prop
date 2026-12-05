import type { BoxPlan, PlotCell } from "../../plan/shape";
import { placeMatrix } from "../batches";
import { ALL_LEVELS, DETAIL_LEVELS, type Kit } from "./kit";

/** A plotted layout: the plots as light patches with marking stones at their corners, and the internal roads. */
export const plotKit: Kit<{ plots: PlotCell[]; roads: BoxPlan[] }> = {
  name: "plot",
  levels: ALL_LEVELS,
  draw: (context, layout) => {
    const { bag, batches } = context;
    const patch = bag.plain(bag.palette.plot);
    const stone = bag.plain(bag.palette["plot-line"]);
    for (const plot of layout.plots) {
      const east = context.east + plot.east;
      const south = context.south + plot.south;
      batches.add(
        "plot-patch",
        bag.box,
        patch,
        placeMatrix(east, 0.06, south, 0, plot.width, 0.08, plot.depth),
        { castShadow: false, pick: context.pick },
      );
      if (DETAIL_LEVELS.includes(context.quality)) {
        batches.add(
          "plot-stone",
          bag.box,
          stone,
          placeMatrix(east - plot.width / 2, 0, south - plot.depth / 2, 0, 0.35, 0.5, 0.35),
          { castShadow: false },
        );
      }
    }
    for (const road of layout.roads) {
      batches.add(
        "site-road",
        bag.box,
        bag.plain(bag.palette.road),
        placeMatrix(
          context.east + road.east,
          0.07,
          context.south + road.south,
          0,
          road.width,
          0.06,
          road.depth,
        ),
        { castShadow: false, pick: context.pick },
      );
    }
  },
};
