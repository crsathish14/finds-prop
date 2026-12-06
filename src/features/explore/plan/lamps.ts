import type { ScenePoint } from "./place";
import { inOutline, LINE_WIDTH, type CityPlan } from "./world";

/**
 * Street lights for the evening (plan step 7, strong devices only): a lamp post every LAMP_SPACING metres along each
 * main road, on alternate sides, standing on the kerb with its arm reaching over the road. Never in the sea or on a
 * project's site. Pure: the lamp kit only draws what this says.
 */

export type StreetLamp = {
  east: number;
  south: number;
  /** Which way the arm reaches (towards the middle of the road), as a unit direction. */
  towardEast: number;
  towardSouth: number;
};

/** Metres between two lamps along a road. */
export const LAMP_SPACING = 45;
/** How far from the middle of the road a post stands: on the kerb, just past the carriageway. */
export const LAMP_SIDE = LINE_WIDTH.road / 2 + 1.2;
/** Room kept between a post and a site's edge. */
const SITE_ROOM = 2;

/** True when a point lies on a site (with a little room round it). */
function onSite(point: ScenePoint, plan: CityPlan): boolean {
  return plan.sites.some(
    (site) =>
      Math.abs(point.east - site.east) < site.plan.width / 2 + SITE_ROOM &&
      Math.abs(point.south - site.south) < site.plan.depth / 2 + SITE_ROOM,
  );
}

/** The lamps along every road of a city plan, the same every time for the same plan. */
export function streetLamps(plan: CityPlan, spacing = LAMP_SPACING): StreetLamp[] {
  const lamps: StreetLamp[] = [];
  for (const line of plan.lines) {
    if (line.kind !== "road") continue;
    let side = 1;
    // The next lamp's distance from the start of the line; the first stands half a spacing in.
    let next = spacing / 2;
    let walked = 0;
    for (let index = 1; index < line.points.length; index += 1) {
      const from = line.points[index - 1];
      const to = line.points[index];
      if (!from || !to) continue;
      const length = Math.hypot(to.east - from.east, to.south - from.south);
      if (length === 0) continue;
      const alongEast = (to.east - from.east) / length;
      const alongSouth = (to.south - from.south) / length;
      while (next <= walked + length) {
        const share = (next - walked) / length;
        // Across the road: a quarter turn from along it.
        const acrossEast = -alongSouth * side;
        const acrossSouth = alongEast * side;
        const lamp: StreetLamp = {
          east: from.east + (to.east - from.east) * share + acrossEast * LAMP_SIDE,
          south: from.south + (to.south - from.south) * share + acrossSouth * LAMP_SIDE,
          towardEast: -acrossEast,
          towardSouth: -acrossSouth,
        };
        if (!(plan.sea && inOutline(lamp, plan.sea)) && !onSite(lamp, plan)) lamps.push(lamp);
        side = -side;
        next += spacing;
      }
      walked += length;
    }
  }
  return lamps;
}
