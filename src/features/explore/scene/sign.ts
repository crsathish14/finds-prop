import type { ScenePalette } from "./colours";

/**
 * The builder's name on a tower (plan step 7): a board standing on the front edge of the roof, its face a canvas
 * picture of the name. The name is the builder's own data, never words of the site; an empty name (the guest's
 * made-up city) draws no board.
 */

/** The board is this many times as wide as it is tall; its picture has the same shape. */
export const SIGN_ASPECT = 5;
/** The sign picture's size, in pixels. */
export const SIGN_PIXELS = { width: 1280, height: 256 } as const;
/** The name may fill this share of the picture's width (the rest is the board's margin). */
export const SIGN_ROOM = 0.9;
/** The letters' largest and smallest size, as a share of the picture's height. */
export const SIGN_LARGEST = 0.5;
export const SIGN_SMALLEST = 0.26;
/** What ends a name that is still too long at the smallest size. */
const CLIPPED = "…";

/** How wide `text` is when drawn at `size` pixels. */
export type MeasureText = (text: string, size: number) => number;

export type FittedSign = { text: string; size: number };

/** The name as drawn: outer spaces dropped, runs of spaces made one. */
export function signName(name: string): string {
  return name.trim().replace(/\s+/g, " ");
}

/**
 * Fits a name into `room` pixels: at the largest size when it fits, else shrunk until it fits, but never below the
 * smallest size; a name still too long there is clipped, ending in an ellipsis. Null for an empty name.
 */
export function fitSignText(
  name: string,
  measure: MeasureText,
  room: number,
  largest: number,
  smallest: number,
): FittedSign | null {
  const text = signName(name);
  if (!text) return null;
  const full = measure(text, largest);
  if (full <= room) return { text, size: largest };
  // Text width grows with its size, so this size makes the name just fit (rounded down to whole pixels).
  const size = Math.max(smallest, Math.floor((largest * room) / full));
  if (measure(text, size) <= room) return { text, size };
  const letters = Array.from(text);
  while (letters.length > 1) {
    letters.pop();
    const clipped = `${letters.join("").trimEnd()}${CLIPPED}`;
    if (measure(clipped, size) <= room) return { text: clipped, size };
  }
  return { text: `${letters.join("")}${CLIPPED}`, size };
}

/** The canvas font for `size` pixels in the scene's sign typeface. */
export function signFont(size: number, family: string): string {
  return `600 ${size}px ${family}`;
}

/**
 * Draws a builder's sign on a canvas. The day picture is the board with the name on it; the glow picture (`glow`) is
 * clear except for the letters, laid on as the evening's emissive map so only the name lights up. Null when there is
 * no canvas (tests in Node) or no name.
 */
export function drawSign(
  name: string,
  palette: ScenePalette,
  glow: boolean,
): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = SIGN_PIXELS.width;
  canvas.height = SIGN_PIXELS.height;
  const paint = canvas.getContext("2d");
  if (!paint) return null;
  const measure: MeasureText = (text, size) => {
    paint.font = signFont(size, palette.font);
    return paint.measureText(text).width;
  };
  const fitted = fitSignText(
    name,
    measure,
    SIGN_PIXELS.width * SIGN_ROOM,
    Math.round(SIGN_PIXELS.height * SIGN_LARGEST),
    Math.round(SIGN_PIXELS.height * SIGN_SMALLEST),
  );
  if (!fitted) return null;
  if (!glow) {
    paint.fillStyle = palette.css(palette.sign);
    paint.fillRect(0, 0, SIGN_PIXELS.width, SIGN_PIXELS.height);
  }
  paint.font = signFont(fitted.size, palette.font);
  paint.textAlign = "center";
  paint.textBaseline = "middle";
  paint.fillStyle = palette.css(glow ? palette["sign-lit"] : palette["sign-text"]);
  paint.fillText(fitted.text, SIGN_PIXELS.width / 2, SIGN_PIXELS.height / 2);
  return canvas;
}
