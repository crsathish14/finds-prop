import { describe, expect, it } from "vitest";
import { clipPlanes, depthStep, NEAR_MAX, NEAR_MIN } from "../camera/clip";
import { DEFAULT_LIMITS, MIN_CAMERA_HEIGHT } from "../camera/orbit";
import { LAYER_GAP } from "../scene/site-layers";

/** A flight's hop adds up to this much to the camera's distance (camera/orbit.ts planFlight). */
const HIGHEST_HOP = 900;
/** Distances (metres from the focus) from the closest view out to a far one, a few per step. */
const distances = (from: number, to: number): number[] => {
  const list: number[] = [];
  for (let radius = from; radius <= to; radius *= 1.25) list.push(radius);
  return [...list, to];
};

describe("UT-explore-clip: the camera's near and far planes keep the ground's flat parts apart", () => {
  it("shows the cause: the old fixed 1 m near plane could not tell the site's 2-4 cm layers apart mid-flight", () => {
    // 600 m is where a flight's hop takes the camera between two sites of one builder.
    expect(depthStep(600, { near: 1, far: 6000 })).toBeGreaterThan(0.02);
  });

  it("keeps the step at the focus under a millimetre and at twice the distance under 3 mm at project distance", () => {
    for (const radius of distances(DEFAULT_LIMITS.minRadius, 300)) {
      const planes = clipPlanes(radius);
      expect(depthStep(radius, planes)).toBeLessThan(0.001);
      expect(depthStep(radius * 2, planes)).toBeLessThan(0.003);
    }
  });

  it("keeps the step at builder distance, with a flight's hop, well under the gap between site layers", () => {
    for (const radius of distances(300, DEFAULT_LIMITS.maxRadius + HIGHEST_HOP)) {
      const planes = clipPlanes(radius);
      expect(depthStep(radius, planes)).toBeLessThan(LAYER_GAP / 3);
    }
    for (const radius of distances(300, 1500)) {
      expect(depthStep(radius * 2, clipPlanes(radius))).toBeLessThan(LAYER_GAP / 2);
    }
  });

  it("never puts the near plane past what the camera looks at: under half its lowest height above the ground", () => {
    for (const radius of distances(DEFAULT_LIMITS.minRadius, 20000)) {
      const lowest = Math.max(MIN_CAMERA_HEIGHT, radius * Math.cos(DEFAULT_LIMITS.maxPolar));
      const { near } = clipPlanes(radius);
      expect(near).toBeLessThanOrEqual(lowest / 2);
      expect(near).toBeGreaterThanOrEqual(NEAR_MIN);
      expect(near).toBeLessThanOrEqual(NEAR_MAX);
    }
  });

  it("keeps the far plane beyond the fog's far edge, so the fogged city's edge is still drawn", () => {
    for (const radius of distances(DEFAULT_LIMITS.minRadius, 20000)) {
      expect(clipPlanes(radius).far).toBeGreaterThanOrEqual(radius * 4.5 + 600);
    }
  });
});
