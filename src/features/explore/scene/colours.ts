import { Color } from "three";
import { ELEVATION_COLOURS, type ElevationColour } from "../elevation/parts";
import { CAR_COLOURS, GLASS_COLOURS, WALL_COLOURS } from "../plan/shape";

/**
 * The scene's colours, read once from the custom properties in src/styles/explore.css (ADR-234: colour values live
 * only under src/styles). A property that is missing (no stylesheet, a test) falls back to a neutral grey, so the
 * scene still draws.
 */

const NAMES = [
  "sky",
  "sky-low",
  "fog",
  "sun",
  "hemi-sky",
  "hemi-ground",
  "land",
  "land-dark",
  "site",
  "lawn",
  "road",
  "road-line",
  "kerb",
  "water",
  "sea",
  "sand",
  "frame",
  "band",
  "slab",
  "railing",
  "roof",
  "tank",
  "tile",
  "door",
  "wall-boundary",
  "pillar",
  "pool",
  "deck",
  "plot",
  "plot-line",
  "fence",
  "tree",
  "tree-dark",
  "trunk",
  "crane",
  "board",
  "board-post",
  "pick",
  "stub",
  "free",
  "hold",
  "sold",
  "solar",
  "court",
  "court-line",
  "track",
  "play-pad",
  "play-frame",
  "night-sky",
  "night-fog",
  "moon",
  "night-hemi-sky",
  "night-hemi-ground",
  "window-lit",
  "window-lit-2",
  "window-lit-3",
  "lamp",
  "lamp-glow",
  "lamp-post",
  "sign",
  "sign-text",
  "sign-lit",
  "sky-top",
  "night-sky-top",
  "contact-shade",
] as const;

export type ColourName = (typeof NAMES)[number];

export type ScenePalette = Record<ColourName, Color> & {
  walls: Color[];
  glass: Color[];
  cars: Color[];
  /** The named colours of building descriptions (ADR-237), from `--explore-elevation-<name>`. */
  elevation: Record<ElevationColour, Color>;
  /** The raw text of a colour, for drawing on canvases (facade textures). */
  css: (colour: Color) => string;
  /** The font family of the builder's name on towers (canvas pictures), from the site's own type tokens. */
  font: string;
};

/** The sign's font family when no stylesheet gives one (a test). */
const FALLBACK_FONT = "sans-serif";

/** A neutral grey, as red, green and blue from 0 to 1. */
const FALLBACK: [number, number, number] = [0.6, 0.6, 0.6];

/** Reads a custom property from an element's computed style. */
function reader(element: Element | null): (name: string) => string {
  if (!element || typeof getComputedStyle !== "function") return () => "";
  const style = getComputedStyle(element);
  return (name) => style.getPropertyValue(`--explore-${name}`).trim();
}

function colour(text: string): Color {
  const parsed = new Color(...FALLBACK);
  if (text) parsed.setStyle(text);
  return parsed;
}

/** The palette, read from `element` (usually document.documentElement). */
export function readPalette(element: Element | null): ScenePalette {
  const read = reader(element);
  const named = Object.fromEntries(NAMES.map((name) => [name, colour(read(name))])) as Record<
    ColourName,
    Color
  >;
  const list = (prefix: string, count: number) =>
    Array.from({ length: count }, (_, index) => colour(read(`${prefix}-${index + 1}`)));
  return {
    ...named,
    walls: list("wall", WALL_COLOURS),
    glass: list("glass", GLASS_COLOURS),
    cars: list("car", CAR_COLOURS),
    elevation: Object.fromEntries(
      ELEVATION_COLOURS.map((name) => [name, colour(read(`elevation-${name}`))]),
    ) as Record<ElevationColour, Color>,
    css: (value) => `#${value.getHexString()}`,
    font: read("sign-font") || FALLBACK_FONT,
  };
}
