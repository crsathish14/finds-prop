import {
  Color,
  DataTexture,
  EquirectangularReflectionMapping,
  LinearFilter,
  RGBAFormat,
  SRGBColorSpace,
  Vector3,
  type Texture,
} from "three";
import type { ScenePalette } from "./colours";

/**
 * The sky of the real-looking finish (plan step 7, strong devices only): a gradient from a hazy horizon up to a deeper
 * blue overhead, with a soft glow round the sun (in the evening: a dusk sky and a faint glow round the moon).
 *
 * It is worked out here, on the CPU, as a small panorama picture (equirectangular: across is the compass, up is the
 * height above the horizon), once when the scene starts. The same picture serves twice:
 * - as the scene's background. three.js draws a background behind everything, at the far plane, whatever the camera's
 *   moving near and far planes are (camera/clip.ts), so the sky needs no fitting to them;
 * - as the environment that glass and water reflect (a smaller copy, with the ground's colour below the horizon).
 *
 * At the horizon the sky has the fog's colour, so the fogged edge of the city melts into it (the haze).
 */

/** Where the sun (in the evening, the moon) stands, seen from what the camera looks at: south-west and high. */
export const SUN_OFFSET = { east: -0.55, up: 1.1, south: 0.75 } as const;

/** The sun's direction as a unit vector (three's x = east, y = up, z = south). */
export const SUN_DIRECTION = new Vector3(
  SUN_OFFSET.east,
  SUN_OFFSET.up,
  SUN_OFFSET.south,
).normalize();

/** The background panorama, in pixels (a smooth gradient: small is enough). */
export const SKY_SIZE = { width: 256, height: 128 } as const;
/** The reflected environment, in pixels (three blurs it further for rough surfaces). */
export const ENVIRONMENT_SIZE = { width: 64, height: 32 } as const;

/** The sky's colours from the horizon up, the ground's colour below it, and the glow round the sun or moon. */
export type SkyBands = {
  top: Color;
  middle: Color;
  horizon: Color;
  ground: Color;
  glow: Color;
  /** How strongly the sun or moon glows, 0 to 1. */
  glowStrength: number;
};

/** The day's or the evening's sky, from the colour tokens. The horizon is the fog's colour. */
export function skyBands(palette: ScenePalette, mode: "day" | "evening"): SkyBands {
  if (mode === "evening") {
    return {
      top: palette["night-sky-top"],
      middle: palette["night-sky"],
      horizon: palette["night-fog"],
      ground: palette["night-hemi-ground"],
      glow: palette.moon,
      glowStrength: 0.15,
    };
  }
  return {
    top: palette["sky-top"],
    middle: palette.sky,
    horizon: palette.fog,
    ground: palette.land,
    glow: palette.sun,
    glowStrength: 0.35,
  };
}

/** Where the middle band of the sky is fullest, as the height above the horizon (the sine of the angle). */
const MIDDLE_AT = 0.22;
/** Below the horizon the ground's colour comes in over this much (the sine of the angle). */
const GROUND_FADE = 0.2;

function smooth(from: number, to: number, value: number): number {
  const share = Math.min(Math.max((value - from) / (to - from), 0), 1);
  return share * share * (3 - 2 * share);
}

/**
 * The sky's colour in a direction: `up` is the direction's height (-1 straight down, 0 the horizon, 1 straight up),
 * `sunward` how much it points at the sun (the dot product of the two unit vectors), `groundMix` how much of the
 * ground's colour shows below the horizon (0 for the background, whose lower half is hidden by the ground and then
 * meets the fogged ground; 1 for reflections). Writes into `out` and returns it.
 */
export function skyColour(
  bands: SkyBands,
  up: number,
  sunward: number,
  groundMix: number,
  out: Color = new Color(),
): Color {
  const high = Math.min(Math.max(up, 0), 1);
  out.copy(bands.horizon);
  out.lerp(bands.middle, smooth(0, MIDDLE_AT, high));
  out.lerp(bands.top, smooth(MIDDLE_AT, 1, high));
  const below = Math.min(Math.max(-up / GROUND_FADE, 0), 1);
  out.lerp(bands.ground, below * groundMix);
  const toward = Math.max(sunward, 0);
  const glow = bands.glowStrength * (Math.pow(toward, 48) * 1.5 + Math.pow(toward, 6) * 0.3);
  out.lerp(bands.glow, Math.min(glow, 1));
  return out;
}

/**
 * The panorama as sRGB bytes (red, green, blue, alpha per pixel), the first row at the bottom (straight down) and
 * the columns round the compass as three.js reads an equirectangular picture.
 */
export function skyValues(
  bands: SkyBands,
  width: number,
  height: number,
  groundMix: number,
): Uint8Array {
  const values = new Uint8Array(width * height * 4);
  const colour = new Color();
  // The same colour in sRGB, as the picture stores it.
  const rgb = new Color();
  const direction = new Vector3();
  for (let row = 0; row < height; row += 1) {
    const latitude = ((row + 0.5) / height - 0.5) * Math.PI;
    for (let column = 0; column < width; column += 1) {
      const longitude = ((column + 0.5) / width - 0.5) * Math.PI * 2;
      direction.set(
        Math.cos(latitude) * Math.cos(longitude),
        Math.sin(latitude),
        Math.cos(latitude) * Math.sin(longitude),
      );
      skyColour(bands, direction.y, direction.dot(SUN_DIRECTION), groundMix, colour);
      colour.getRGB(rgb, SRGBColorSpace);
      const at = (row * width + column) * 4;
      values[at] = Math.round(Math.min(Math.max(rgb.r, 0), 1) * 255);
      values[at + 1] = Math.round(Math.min(Math.max(rgb.g, 0), 1) * 255);
      values[at + 2] = Math.round(Math.min(Math.max(rgb.b, 0), 1) * 255);
      values[at + 3] = 255;
    }
  }
  return values;
}

/** The panorama as a texture three.js can use as a background or an environment. */
export function skyTexture(
  bands: SkyBands,
  size: { width: number; height: number },
  groundMix: number,
): Texture {
  const texture = new DataTexture(
    skyValues(bands, size.width, size.height, groundMix),
    size.width,
    size.height,
    RGBAFormat,
  );
  texture.mapping = EquirectangularReflectionMapping;
  texture.colorSpace = SRGBColorSpace;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}
