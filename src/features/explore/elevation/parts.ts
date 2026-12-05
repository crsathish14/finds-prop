/**
 * The fixed lists a building description (ADR-237) may use: outline shapes, bay parts, colour names, patterns and
 * options. Plain constants with no framework, shared by the rules (schema.ts), the building plan (plan/elevation.ts)
 * and the drawing kits (scene/kits/elevation). A new part is added here first, then to the rules, the plan and a kit.
 */

/** The only version so far. A later version gets its own rules; old descriptions keep working. */
export const ELEVATION_VERSION = 1;

/** The largest description, in bytes of its text. */
export const ELEVATION_LIMIT_BYTES = 16 * 1024;

/** The most floors above the ground floor a description can name (the scene draws at most this many). */
export const ELEVATION_MAX_FLOORS = 60;

/** Shapes of the outline seen from above; "points" is a free outline. */
export const OUTLINE_SHAPES = [
  "rectangle",
  "L",
  "U",
  "T",
  "courtyard",
  "cut-corners",
  "points",
] as const;
export type OutlineShapeName = (typeof OUTLINE_SHAPES)[number];

/** Which corner an L shape's cut takes away. */
export const L_CUTS = ["back-right", "back-left", "front-right", "front-left"] as const;
/** Which way a U shape opens. */
export const U_OPENINGS = ["back", "front"] as const;
/** Where a T shape's full-width bar stands. */
export const T_BARS = ["front", "back"] as const;

/** What a bay of a side can hold. */
export const BAY_PARTS = [
  "wall",
  "band",
  "boards",
  "window",
  "window-row",
  "balcony",
  "balcony-frame",
  "box",
  "screen",
] as const;
export type BayPartName = (typeof BAY_PARTS)[number];

/**
 * The colour names a description may use. Each is a token in src/styles/explore.css (`--explore-elevation-<name>`),
 * so every building fits the site's look and no description carries a colour code.
 */
export const ELEVATION_COLOURS = [
  "white",
  "off-white",
  "cream",
  "beige",
  "sand",
  "warm-grey",
  "grey",
  "light-grey",
  "blue-grey",
  "charcoal",
  "black",
  "terracotta",
  "brick",
  "teak",
  "walnut",
  "oak",
] as const;
export type ElevationColour = (typeof ELEVATION_COLOURS)[number];

/** The colour names that are wood: a box or boards in one of these get the wood-look boards picture. */
export const WOOD_COLOURS: readonly ElevationColour[] = ["teak", "walnut", "oak"];

/** Patterns of a screen panel, drawn by the app's own code. */
export const SCREEN_PATTERNS = ["tree", "leaves", "lines", "dots"] as const;
export type ScreenPattern = (typeof SCREEN_PATTERNS)[number];

export const RAILINGS = ["glass", "bars", "solid"] as const;
export type Railing = (typeof RAILINGS)[number];

export const GATES = ["slats", "bars", "solid"] as const;
export type GateKind = (typeof GATES)[number];

export const PARAPETS = ["plain", "overhang"] as const;
export const BOARD_DIRECTIONS = ["horizontal", "vertical"] as const;
export const WINDOW_SIZES = ["small", "medium", "large", "tall"] as const;
export type WindowSize = (typeof WINDOW_SIZES)[number];
/** A window inside boards or a box: plain glass, or with a frame in the accent colour. */
export const INSET_WINDOWS = ["plain", "framed", "none"] as const;

/** The building's four colour roles and what each is when the description leaves it out. */
export const DEFAULT_COLOURS = {
  body: "warm-grey",
  trim: "white",
  accent: "charcoal",
  wood: "teak",
} as const satisfies Record<string, ElevationColour>;
