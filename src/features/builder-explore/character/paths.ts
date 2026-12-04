/**
 * The SVG path and transform strings the walking man is drawn with, built here as plain strings so
 * the markup in walk-character.tsx stays free of inline text (R-FE-21). Coordinates are in the
 * figure's own units (look.ts, FIGURE_BOX). Shadow shapes follow the comic style rules in
 * src/styles/walk-character.css: one hard-edged shadow per part, on the side away from a light at
 * the top left.
 */
import { FIGURE_BOX } from "./look";

export const rounded = (value: number) => Math.round(value * 100) / 100;

export const rotate = (degrees: number, pointX: number, pointY: number) =>
  `rotate(${rounded(degrees)} ${rounded(pointX)} ${rounded(pointY)})`;

export const moveDown = (amount: number) => `translate(0 ${rounded(amount)})`;

export const MIRROR = `translate(${FIGURE_BOX.width} 0) scale(-1 1)`;

/** A straight line, for creases and seams. */
export const line = (fromX: number, fromY: number, toX: number, toY: number) =>
  `M${rounded(fromX)} ${rounded(fromY)}L${rounded(toX)} ${rounded(toY)}`;

/** A rounded, tapering limb down the line x = `centre` from `top` to `bottom`, with those widths there. */
export function capsule(
  centre: number,
  top: number,
  bottom: number,
  topWidth: number,
  bottomWidth: number,
) {
  const upper = topWidth / 2;
  const lower = bottomWidth / 2;
  return [
    `M${rounded(centre - upper)} ${rounded(top)}`,
    `A${rounded(upper)} ${rounded(upper)} 0 0 1 ${rounded(centre + upper)} ${rounded(top)}`,
    `L${rounded(centre + lower)} ${rounded(bottom)}`,
    `A${rounded(lower)} ${rounded(lower)} 0 0 1 ${rounded(centre - lower)} ${rounded(bottom)}Z`,
  ].join(" ");
}

/** How far from the middle of a limb its shadow starts, as a share of the half width. */
const SHADE_START = 0.15;

/**
 * The hard-edged shadow strip of a capsule limb: the outer part of the limb on one side (`side` 1 is
 * the limb's own right, -1 its left). It turns with the limb, as cel shading does.
 */
export function capsuleShade(
  centre: number,
  top: number,
  bottom: number,
  topWidth: number,
  bottomWidth: number,
  side: 1 | -1 = 1,
) {
  const upper = topWidth / 2;
  const lower = bottomWidth / 2;
  const rise = Math.sqrt(1 - SHADE_START * SHADE_START);
  const sweep = side === 1 ? 1 : 0;
  return [
    `M${rounded(centre + side * SHADE_START * upper)} ${rounded(top - rise * upper)}`,
    `A${rounded(upper)} ${rounded(upper)} 0 0 ${sweep} ${rounded(centre + side * upper)} ${rounded(top)}`,
    `L${rounded(centre + side * lower)} ${rounded(bottom)}`,
    `A${rounded(lower)} ${rounded(lower)} 0 0 ${sweep} ${rounded(centre + side * SHADE_START * lower)} ${rounded(bottom + rise * lower)}Z`,
  ].join(" ");
}

/* ---------- Feet ---------- */

/** A loafer in side view, toe forward, from the heel and toe ends, the ankle and the sole line. */
export function sideShoePath(
  centre: number,
  heel: number,
  toe: number,
  ankle: number,
  sole: number,
) {
  return `M${heel - 0.5} ${ankle + 1}C${heel - 0.5} ${ankle - 1.5} ${heel + 2} ${ankle - 2.5} ${centre} ${ankle - 2.5}L${centre + 6} ${ankle - 1.5}C${centre + 12} ${ankle - 1} ${toe - 1} ${ankle + 1} ${toe + 0.5} ${ankle + 4}C${toe + 1} ${sole - 1} ${toe} ${sole} ${toe - 2} ${sole}L${heel + 1} ${sole}C${heel - 0.2} ${sole} ${heel - 0.5} ${sole - 1} ${heel - 0.5} ${sole - 2.5}Z`;
}

/** The lower band of the side shoe, in shadow. */
export function sideShoeShade(heel: number, toe: number, sole: number) {
  return `M${heel - 0.4} ${sole - 4.8}L${toe - 0.6} ${sole - 4.4}C${toe + 0.2} ${sole - 4} ${toe + 0.7} ${sole - 3} ${toe + 0.7} ${sole - 2}L${heel - 0.4} ${sole - 2}Z`;
}

export function sideSolePath(heel: number, toe: number, sole: number) {
  return `M${heel - 0.4} ${sole - 2}L${toe + 0.8} ${sole - 2}C${toe + 0.5} ${sole - 0.6} ${toe - 0.5} ${sole} ${toe - 2} ${sole}L${heel + 1} ${sole}C${heel} ${sole} ${heel - 0.4} ${sole - 0.8} ${heel - 0.4} ${sole - 2}Z`;
}

/** The loafer's strap over the instep. */
export function sideShoeStrap(centre: number, ankle: number) {
  return `M${centre + 3} ${ankle - 2.2}Q${centre + 6.5} ${ankle + 0.8} ${centre + 10.5} ${ankle - 0.3}`;
}

/** A loafer seen from the front, on the visitor's left; the other is its mirror. */
export const FRONT_SHOE =
  "M44.5 213C44.5 208.5 48 206.5 52 206.5C56 206.5 58.5 208.5 58.5 212.5C58.5 215 57 216 54.5 216L47.5 216C45.5 216 44.5 215.5 44.5 213Z";
/** The welt line just above the sole. */
export const FRONT_SHOE_WELT = "M44.9 214.4Q51.5 215.1 58.2 214.4";
export const FRONT_SHOE_SHADE =
  "M44.6 213.4C45 215.4 46 216 47.5 216L54.5 216C57 216 58.4 215 58.5 212.4C55 213.9 49 214.4 44.6 213.4Z";

/* ---------- Hands, wrists, sleeves ---------- */

/** A closed, relaxed hand in side view, knuckles forward, hanging from the wrist. */
export function sideHandPath(centre: number, wrist: number) {
  return `M${centre - 4.5} ${wrist - 3}C${centre - 5} ${wrist + 3} ${centre - 3} ${wrist + 8} ${centre + 1} ${wrist + 8}C${centre + 4.5} ${wrist + 8} ${centre + 5.5} ${wrist + 4} ${centre + 5} ${wrist - 1}C${centre + 5} ${wrist - 2.5} ${centre + 4.5} ${wrist - 3.5} ${centre + 3} ${wrist - 4}L${centre - 3} ${wrist - 4}Z`;
}

export function sideHandShade(centre: number, wrist: number) {
  return `M${centre + 5} ${wrist - 1}C${centre + 5.5} ${wrist + 4} ${centre + 4.5} ${wrist + 8} ${centre + 1} ${wrist + 8}C${centre + 2.6} ${wrist + 6} ${centre + 3.2} ${wrist + 3} ${centre + 3} ${wrist - 1}Z`;
}

/** A hand seen from the front, hanging from the wrist. */
export function frontHandPath(centre: number, wrist: number) {
  return `M${centre - 4.6} ${wrist - 3}C${centre - 5.2} ${wrist + 3} ${centre - 3} ${wrist + 8} ${centre} ${wrist + 8}C${centre + 3} ${wrist + 8} ${centre + 5.2} ${wrist + 3} ${centre + 4.6} ${wrist - 3}L${centre + 3} ${wrist - 4}L${centre - 3} ${wrist - 4}Z`;
}

export function frontHandShade(centre: number, wrist: number, side: 1 | -1) {
  const at = (offset: number) => centre + side * offset;
  return `M${at(1)} ${wrist - 4}L${at(3)} ${wrist - 4}L${at(4.6)} ${wrist - 3}C${at(5.2)} ${wrist + 3} ${at(3)} ${wrist + 8} ${centre} ${wrist + 8}C${at(1.8)} ${wrist + 5} ${at(2)} ${wrist + 1} ${at(1)} ${wrist - 4}Z`;
}

/** The watch strap just above the wrist. */
export function watchPath(centre: number, wrist: number) {
  return `M${centre - 4.2} ${wrist - 6}L${centre + 4.2} ${wrist - 6}L${centre + 4.1} ${wrist - 3}L${centre - 4.1} ${wrist - 3}Z`;
}

/** The rolled-up cuff of the sleeve, just above the elbow. */
export function cuffPath(centre: number, elbow: number) {
  return `M${centre - 6.2} ${elbow - 8}L${centre + 6.2} ${elbow - 8}L${centre + 6} ${elbow - 1.5}Q${centre} ${elbow} ${centre - 6} ${elbow - 1.5}Z`;
}

export function cuffShade(centre: number, elbow: number, side: 1 | -1) {
  const at = (offset: number) => centre + side * offset;
  return `M${at(2)} ${elbow - 8}L${at(6.2)} ${elbow - 8}L${at(6)} ${elbow - 1.5}Q${at(4)} ${elbow - 0.8} ${at(2)} ${elbow - 0.6}Z`;
}

/** A soft fold across the upper sleeve. */
export function sleeveFold(centre: number, shoulder: number) {
  return `M${centre - 3.5} ${shoulder + 13}Q${centre} ${shoulder + 15} ${centre + 2.5} ${shoulder + 12.5}`;
}

/* ---------- Side view: head ---------- */

export const SIDE_HEAD =
  "M50.5 33C50.5 21.5 57.5 14.5 66 14.5C74.5 14.5 79.5 20 79.5 27.5L80.2 32C82.4 34.2 83.2 36.4 81.2 37.8L80.4 38.6C80.6 40.5 80.4 43 79.4 45C78.2 49.4 75 52 70 52C64 52 58.5 49.5 55.5 45.5C52 42 50.5 38 50.5 33Z";
/** Under the jaw and at the back of the head, away from the light. */
export const SIDE_HEAD_SHADE =
  "M55.5 45.5C58.5 49.5 64 52 70 52C75 52 78.2 49.4 79.4 45C77 48.6 73 49.8 69 49.6C63.5 49.2 59 47.6 55.5 45.5Z";
export const SIDE_BEARD =
  "M60.4 38.5C60.8 43.5 63.5 48 68.5 50C72.5 51.4 76.8 50 78.6 46.4L79.3 44.6C77.8 45.8 75.6 46.2 73.6 45.4C70.4 44.4 66.8 43.6 63.8 40.4Z";
export const SIDE_MOUSTACHE = "M75.2 41.6C76.8 40.7 79 40.6 80.4 41.4C79.6 42.6 77 43 75.2 42.4Z";
export const SIDE_MOUTH = "M76.4 43.9Q78.2 44.9 79.6 43.6";
export const SIDE_HAIR =
  "M49 39C46.5 27 52 13.5 64.5 12.5C73 12 79.8 16 80.4 22.5C77.5 21.2 73.5 21 70.5 22.8C67 24.6 63.2 26.5 61.5 30L60.6 38.5C58 40.5 54.5 42.5 51.5 43.5C50 42.5 49.4 41 49 39Z";
/** The light catching the top of the hair. */
export const SIDE_HAIR_LIGHT =
  "M55.5 18C59.5 15 66 14 71.5 15.4C67.5 16.2 62.5 17.6 58.8 20C57.6 19.6 56.4 18.9 55.5 18Z";
/** Clumps of hair, as short strokes. */
export const SIDE_HAIR_CLUMPS = [
  "M70.5 14.4C68.8 17 68.2 19.6 68.8 22.6",
  "M63.5 14C61.8 17.5 61.2 21 62 24.6",
  "M54.2 21C52.8 25.5 52.9 30.5 54.4 34.8",
  "M58.2 24.5C57.4 28 57.6 31 58.6 33.6",
];
export const SIDE_EAR_INNER = "M57.6 33.6Q55.8 36 57.6 38.4";
export const SIDE_BROW = "M70.8 27.2Q73.8 25.8 77.2 27";
export const SIDE_NOSTRIL = "M79.2 37.5Q80.2 38.3 80.8 37.7";

/* ---------- Side view: body ---------- */

export const SIDE_NECK = "M58 44L66 44L66.5 61L57.5 61Z";
export const SIDE_NECK_SHADE = "M58 44L66 44L66.2 52C63.5 50.5 60.5 48 58 46Z";
export const SIDE_SHIRT =
  "M49 109C46 96 45 80 48 68C50 62 55 59 61 58.5L66 58.5C70 60 74 66 75 76C76 88 74 98 72.5 109Z";
/** The front of the shirt below the chest, turned away from the light. */
export const SIDE_SHIRT_SHADE =
  "M72.5 109C74 98 76 88 75 76C74.4 71 73 67 70.8 63.6C72 71 72.2 80 71 90C70 98 69 104 68.4 109Z";
export const SIDE_PLACKET = "M73.6 69C74.2 84 73.2 97 72.2 107";
export const SIDE_SHIRT_FOLD = "M51.5 99Q55.5 103 54 107.5";
export const SIDE_COLLAR = "M58.5 58.6L66.4 58.3L69 62.8L63 61.8Z";
export const SIDE_SEAT = "M47 107C46 116 48 124 56 125.5L66 125.5C72 124.5 74 118 73 107Z";
export const SIDE_SEAT_SHADE =
  "M47.6 117C49 123 52 125.5 56 125.5L66 125.5C70 125 72.4 121 73 116C68 119.4 56 120 47.6 117Z";
export const SIDE_SEAT_LINE = "M47 107C46 116 48 124 56 125.5";
/** The front of the seat, down to where it meets the thigh. */
export const SIDE_SEAT_FRONT = "M73 107C73.6 112 73.4 116.5 72 120";
export const SIDE_BELT = "M47.3 105.5L72.8 105.5L72.6 110.5L47.5 110.5Z";
export const SIDE_BUCKLE = "M69.2 105.2L73.2 105.2L73 110.8L69 110.8Z";
export const SIDE_BELT_LOOPS = [line(53, 105.5, 53, 110.5), line(63.5, 105.5, 63.5, 110.5)];

/* ---------- Front view ---------- */

export const FRONT_FACE =
  "M46.5 32C46.5 21 52.5 15 60 15C67.5 15 73.5 21 73.5 32C73.5 40 72 46 68.5 49.5C66 51.8 63 52.5 60 52.5C57 52.5 54 51.8 51.5 49.5C48 46 46.5 40 46.5 32Z";
export const FRONT_FACE_SHADE =
  "M66 16.5C70.5 18.5 73.5 24 73.5 32C73.5 40 72 46 68.5 49.5C66 51.8 63 52.5 60 52.5C64 50 67.6 46 69 40C70.4 33 69.8 23 66 16.5Z";
export const FRONT_BEARD =
  "M47.6 36.5C48 44 52 51 60 52.8C68 51 72 44 72.4 36.5C71 41.5 69.5 44.5 67 45.6C64.5 44.2 62.5 43.8 60 44.2C57.5 43.8 55.5 44.2 53 45.6C50.5 44.5 49 41.5 47.6 36.5Z";
export const FRONT_MOUSTACHE =
  "M54.8 44.2C57 42.4 59 42.6 60 43.4C61 42.6 63 42.4 65.2 44.2C63 45.2 61.5 45 60 44.6C58.5 45 57 45.2 54.8 44.2Z";
export const FRONT_MOUTH = "M56.4 46.6Q60 50.4 63.6 46.6Q60 47.9 56.4 46.6Z";
export const FRONT_HAIR =
  "M45.6 34C44 21 50.5 11.5 60.5 11.5C70 11.5 76.2 20 74.4 34C73.6 29 72.8 25.5 70.6 23C66.5 25.8 59 25.4 53.2 21.4C50.6 24.6 48.4 28.6 47.6 34Z";
export const FRONT_HAIR_LIGHT =
  "M49 19.5C51 15.5 55 13.2 59.5 13C56.8 14.6 54.6 16.6 53.2 19.2C51.8 19.4 50.4 19.5 49 19.5Z";
export const FRONT_HAIR_CLUMPS = [
  "M53.2 21.4C55.6 17.6 58.8 15.4 62 14.6",
  "M62 23.6C64.5 20 67.5 17.6 70.5 16.8",
  "M48.4 27.4C48.6 24.6 49.4 22.4 50.6 20.6",
];
export const FRONT_EAR_LEFT = { centreX: 45.8, centreY: 35 } as const;
export const FRONT_EAR_RIGHT = { centreX: 74.2, centreY: 35 } as const;
/** The right ear, away from the light, is in shadow. */
export const FRONT_EAR_RIGHT_SHADE = "M74.2 30.4A2.8 4.6 0 0 1 74.2 39.6Z";
export const FRONT_EAR_INNERS = ["M45.4 32.6Q44.2 35 45.6 37.6", "M74.6 32.6Q75.8 35 74.4 37.6"];
export const FRONT_BROWS = ["M50.8 28.2Q53.8 26.8 56.6 28", "M63.4 28Q66.2 26.8 69.2 28.2"];
export const FRONT_NOSE = "M59.4 34.5Q58.6 38.5 60.8 39";
export const FRONT_NECK = "M55.5 44L64.5 44L64.5 60L55.5 60Z";
export const FRONT_NECK_SHADE = "M55.5 44L64.5 44L64.5 51C61 52.5 58.5 52.5 55.5 51Z";
export const FRONT_SHIRT =
  "M41 66C41 61.5 46 59 51 58.5L69 58.5C74 59 79 61.5 79 66L77.5 90C77 97 76.5 102 76 108L44 108C43.5 102 43 97 42.5 90Z";
export const FRONT_SHIRT_SHADE =
  "M70 58.8C74 59.5 79 61.5 79 66L77.5 90C77 97 76.5 102 76 108L69 108C70.5 98 71 85 70.6 74C70.4 68 70.2 63 70 58.8Z";
export const FRONT_V = "M54 58L60 64.5L66 58Z";
export const FRONT_COLLARS = [
  "M53.5 57.5L60 63.5L55.5 66.5L51.5 59.5Z",
  "M66.5 57.5L60 63.5L64.5 66.5L68.5 59.5Z",
];
export const FRONT_PLACKET = "M60 64L60 106";
export const FRONT_POCKET = "M64.5 72.5L70.5 72.5L70.5 78.5Q67.5 80 64.5 78.5Z";
export const FRONT_SHIRT_FOLDS = ["M47 98Q50 101.5 49 106", "M73 98.5Q71 102 72 106"];
export const FRONT_SEAT = "M44 107L76 107L77 121C72 126 48 126 43 121Z";
export const FRONT_SEAT_SHADE = "M62 107L76 107L77 121C74 123.5 68 124.8 62 125Z";
export const FRONT_SEAT_SIDES = [line(44, 107, 43, 121), line(76, 107, 77, 121)];
export const FRONT_FLY = "M60 111L60 123";
export const FRONT_BELT = "M43.8 105L76.2 105L76.4 110L43.6 110Z";
export const FRONT_BUCKLE = "M57.5 104.6L62.5 104.6L62.5 110.4L57.5 110.4Z";
export const FRONT_BELT_LOOPS = [line(49, 105, 49, 110), line(71, 105, 71, 110)];
