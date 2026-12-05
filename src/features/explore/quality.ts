/**
 * Quality levels of the 3D view (ADR-234, a day-one foundation): strong, normal and weak. Every drawing kit says on
 * which levels it draws; the light and the renderer read the level's settings. A device too weak for 3D, or one
 * without WebGL, gets the plain list instead (decided by the page, not here).
 */

export type QualityLevel = "strong" | "normal" | "weak";

export type QualitySettings = {
  level: QualityLevel;
  /** Highest device pixel ratio the canvas is drawn at (screen sharpness). */
  maxPixelRatio: number;
  /** Soft shadows from the sun. */
  shadows: boolean;
  shadowMapSize: number;
  antialias: boolean;
  /** Draw the full detail (balconies, railings, roof parts, cars) when the camera is near. */
  detail: boolean;
  /** Trees on the open ground, as a share of what the plan offers. */
  groundTrees: number;
  /**
   * Can draw the evening (lit windows, street lights, a dusk sky; plan step 7). A heavy item, so strong devices only:
   * normal and weak devices always get the day view, whatever the page asks for.
   */
  evening: boolean;
  /**
   * A real-looking finish (plan step 7): a sky with haze at the horizon, facades whose glass is smooth and reflects the
   * sky while the walls stay matt, a fine grain on the ground, water that reflects the sky, and soft shadows where the
   * buildings meet the ground. A heavy item, so strong devices only: normal and weak devices keep the plain look.
   */
  realistic: boolean;
};

export const QUALITY: Record<QualityLevel, QualitySettings> = {
  strong: {
    level: "strong",
    maxPixelRatio: 2,
    shadows: true,
    shadowMapSize: 2048,
    antialias: true,
    detail: true,
    groundTrees: 1,
    evening: true,
    realistic: true,
  },
  normal: {
    level: "normal",
    maxPixelRatio: 1.5,
    shadows: false,
    shadowMapSize: 0,
    antialias: true,
    detail: true,
    groundTrees: 0.6,
    evening: false,
    realistic: false,
  },
  weak: {
    level: "weak",
    maxPixelRatio: 1,
    shadows: false,
    shadowMapSize: 0,
    antialias: false,
    detail: false,
    groundTrees: 0.25,
    evening: false,
    realistic: false,
  },
};

/**
 * The same levels without the real-looking finish. Fixed Design Lab pictures use them (the page views that stand
 * still, and engine views that opt out): every finished view builds its own sky reflections and heavier shaders, and
 * the discovery board must be photographed within its time limit. Visitors always get QUALITY.
 */
export const PLAIN_QUALITY: Record<QualityLevel, QualitySettings> = {
  strong: { ...QUALITY.strong, realistic: false },
  normal: QUALITY.normal,
  weak: QUALITY.weak,
};

/** The settings of a level, with or without the real-looking finish (where the level has it). */
export function settingsFor(level: QualityLevel, finish = true): QualitySettings {
  return finish ? QUALITY[level] : PLAIN_QUALITY[level];
}

export type DeviceHints = {
  /** navigator.hardwareConcurrency */
  cores?: number | undefined;
  /** navigator.deviceMemory, in GB (Chrome only) */
  memory?: number | undefined;
  /** A phone or tablet (coarse pointer). */
  touch?: boolean | undefined;
  /** The screen's width in CSS pixels. */
  screenWidth?: number | undefined;
  /** The largest texture the GPU takes (gl.MAX_TEXTURE_SIZE). */
  maxTextureSize?: number | undefined;
  /** The user asked to save data. */
  saveData?: boolean | undefined;
};

/** The level for a device, from what the browser tells us. Unknown values count as a middling device. */
export function qualityFor(hints: DeviceHints): QualityLevel {
  const cores = hints.cores ?? 4;
  const memory = hints.memory ?? 4;
  if (hints.saveData) return "weak";
  if ((hints.maxTextureSize ?? 4096) < 4096) return "weak";
  if (cores <= 2 || memory <= 2) return "weak";
  if (hints.touch) return cores >= 8 && memory >= 6 ? "normal" : cores >= 4 ? "normal" : "weak";
  return cores >= 8 && memory >= 8 ? "strong" : "normal";
}

/** True when a part that declares `levels` is drawn at `level`. */
export function drawsAt(levels: readonly QualityLevel[], level: QualityLevel): boolean {
  return levels.includes(level);
}
