import type { ElevationDescription } from "./schema";

/**
 * The building of the plan's sample elevation picture (ADR-237): a G + 3 Chennai apartment on stilts with parking
 * under it, written as a building description by hand. Not a real project. The Design Lab draws it and the tests
 * check it, so every part of the first set is used at least once.
 *
 * - The front (side 1), left to right: a column of small white-framed windows with sunshades; a charcoal balcony
 *   frame over floors 1 and 2 with glass railings and a white tree-pattern screen in the middle; a strip of teak
 *   boards with framed windows and wall lights. The top floor has a teak box with a framed window on the left, a
 *   recessed white balcony in the middle and the teak strip on the right.
 * - The left side (side 4), back to front: a charcoal strip with windows, white recessed balconies, a plain band of
 *   wall, then a row of white-framed windows with sunshades.
 * - The right side and the back are not in the picture: plain wall with windows spread evenly.
 * - A white overhanging parapet with planters along the front, a white compound wall with pillars and a slatted gate.
 */
export const SAMPLE_ELEVATION: ElevationDescription = {
  version: 1,
  outline: { shape: "rectangle", width: 14, depth: 18 },
  ground: { stilt: true, parking: true, lobby: true },
  sides: {
    "1": {
      bays: [
        { width: 3, part: "window", frame: "white", sunshade: true, size: "small" },
        {
          width: 7.5,
          part: "balcony-frame",
          floors: [1, 2],
          railing: "glass",
          screen: "tree",
          frameColour: "charcoal",
        },
        {
          width: 3.5,
          part: "boards",
          material: "teak",
          window: "framed",
          wallLights: true,
        },
      ],
      floors: {
        top: [
          { width: 6, part: "box", material: "teak", sticksOut: 1.2, window: "framed" },
          { width: 4.5, part: "balcony", sticksOut: 0, railing: "glass", colour: "white" },
          {
            width: 3.5,
            part: "boards",
            material: "teak",
            window: "framed",
            wallLights: true,
          },
        ],
      },
    },
    "4": {
      bays: [
        { width: 3, part: "window", colour: "charcoal", size: "small", sunshade: true },
        { width: 4, part: "balcony", sticksOut: 0, railing: "glass", colour: "white" },
        { width: 1.5, part: "band", colour: "white", sticksOut: 0.1 },
        {
          width: 9.5,
          part: "window-row",
          every: 3.2,
          frame: "white",
          sunshade: true,
          size: "small",
        },
      ],
    },
  },
  top: { parapet: "overhang", terrace: { planters: true } },
  compound: { wall: true, gate: "slats" },
  colours: { body: "warm-grey", trim: "white", accent: "charcoal", wood: "teak" },
};
