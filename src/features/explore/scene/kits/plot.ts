import type { BoxPlan, PlotCell } from "../../plan/shape";
import { placeMatrix } from "../batches";
import { flatMaterial, flatMatrix } from "../site-layers";
import { ALL_LEVELS, DETAIL_LEVELS, type Kit } from "./kit";

/** A plotted layout: the plots as light patches with marking stones at their corners, and the internal roads. */
export const plotKit: Kit<{ plots: PlotCell[]; roads: BoxPlan[] }> = {
  name: "plot",
  levels: ALL_LEVELS,
  draw: (context, layout) => {
    const { bag, batches } = context;
    const patch = flatMaterial(bag, "plot-patch", bag.palette.plot);
    const stone = bag.plain(bag.palette["plot-line"]);
    for (const plot of layout.plots) {
      const east = context.east + plot.east;
      const south = context.south + plot.south;
      batches.add(
        "plot-patch",
        bag.box,
        patch,
        flatMatrix("plot-patch", east, south, plot.width, plot.depth),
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
        flatMaterial(bag, "site-road", bag.palette.road),
        flatMatrix(
          "site-road",
          context.east + road.east,
          context.south + road.south,
          road.width,
          road.depth,
        ),
        { castShadow: false, pick: context.pick },
      );
    }
  },
};
