import type { AmenityPlan } from "../../plan/amenities";
import { placeMatrix } from "../batches";
import { flatMaterial, flatTop, type FlatPart } from "../site-layers";
import { DETAIL_LEVELS, type Kit } from "./kit";

/** The width of the running lane, in metres. */
const LANE = 1.8;

/**
 * A jogging track: a rounded loop (a stadium shape: a straight middle and two round ends) in the track's red, with a
 * lawn inside it, so the lane is what shows. Drawn as two stacked stadium shapes from the shared box and cylinder.
 * Strong and normal levels.
 */
export const trackKit: Kit<AmenityPlan> = {
  name: "track",
  levels: DETAIL_LEVELS,
  draw: (context, track) => {
    const { bag, batches } = context;
    const pick = context.pick;
    const east = context.east + track.east;
    const south = context.south + track.south;
    const along = track.width >= track.depth;
    const long = along ? track.width : track.depth;
    const short = along ? track.depth : track.width;
    const stadium = (name: FlatPart, colour: typeof bag.palette.track, inset: number) => {
      const across = short - inset * 2;
      const straight = long - short;
      const top = flatTop(name);
      const material = flatMaterial(bag, name, colour);
      batches.add(
        `${name}-middle`,
        bag.box,
        material,
        placeMatrix(east, 0, south, 0, along ? straight : across, top, along ? across : straight),
        { castShadow: false, pick },
      );
      for (const end of [-1, 1]) {
        const endEast = along ? east + end * (straight / 2) : east;
        const endSouth = along ? south : south + end * (straight / 2);
        batches.add(
          `${name}-end`,
          bag.cylinder,
          material,
          placeMatrix(endEast, 0, endSouth, 0, across, top, across),
          { castShadow: false, pick },
        );
      }
    };
    // Both stand on the ground and rise above the site's floor: the lane on layer 1, the lawn inside it on layer 2.
    stadium("track-lane", bag.palette.track, 0);
    stadium("track-lawn", bag.palette.lawn, LANE);
  },
};
