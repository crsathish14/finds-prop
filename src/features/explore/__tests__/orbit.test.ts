import { describe, expect, it } from "vitest";
import {
  cameraPosition,
  clampOrbit,
  DEFAULT_LIMITS,
  dragOrbit,
  easeInOut,
  flightAt,
  flightDone,
  frameBox,
  MIN_CAMERA_HEIGHT,
  planFlight,
  shortestTurn,
  wheelFactor,
  zoomOrbit,
  type Orbit,
} from "../camera/orbit";

const start: Orbit = { focusX: 0, focusY: 0, focusZ: 0, radius: 500, azimuth: 0, polar: 1 };

describe("UT-explore-orbit: the camera circles a focus within limits (ADR-234)", () => {
  it("keeps the tilt between nearly overhead and nearly level, and the distance in range", () => {
    expect(clampOrbit({ ...start, polar: 0 }).polar).toBe(DEFAULT_LIMITS.minPolar);
    expect(clampOrbit({ ...start, polar: 3 }).polar).toBe(DEFAULT_LIMITS.maxPolar);
    expect(clampOrbit({ ...start, radius: 1 }).radius).toBe(DEFAULT_LIMITS.minRadius);
    expect(clampOrbit({ ...start, radius: 1e6 }).radius).toBe(DEFAULT_LIMITS.maxRadius);
  });

  it("never goes under the ground", () => {
    for (const polar of [0.2, 0.8, 1.2, 1.45]) {
      const orbit = clampOrbit({ ...start, radius: 30, polar });
      expect(cameraPosition(orbit).up).toBeGreaterThanOrEqual(MIN_CAMERA_HEIGHT - 1e-9);
    }
  });

  it("stands south of the focus at azimuth 0, looking north", () => {
    const at = cameraPosition(start);
    expect(at.south).toBeGreaterThan(0);
    expect(at.east).toBeCloseTo(0, 6);
  });

  it("turns with a sideways drag, tilts with an up and down drag, and zooms by a factor", () => {
    expect(dragOrbit(start, 100, 0).azimuth).toBeLessThan(0);
    expect(dragOrbit(start, 0, 50).polar).toBeLessThan(1);
    expect(zoomOrbit(start, 0.5).radius).toBe(250);
    expect(wheelFactor(100)).toBeGreaterThan(1);
    expect(wheelFactor(-100)).toBeLessThan(1);
  });

  it("turns the short way round", () => {
    expect(shortestTurn(0.1, Math.PI * 2 - 0.1)).toBeCloseTo(-0.2, 6);
    expect(shortestTurn(-3, 3)).toBeCloseTo(6 - Math.PI * 2, 6);
  });

  it("eases in and out, from 0 to 1", () => {
    expect(easeInOut(0)).toBe(0);
    expect(easeInOut(0.5)).toBe(0.5);
    expect(easeInOut(1)).toBe(1);
    expect(easeInOut(0.1)).toBeLessThan(0.1);
  });

  it("flies from one view to another with a hop that grows with the distance", () => {
    const target: Orbit = { ...start, focusX: 1000, radius: 200 };
    const flight = planFlight(start, target);
    expect(flight.hop).toBeGreaterThan(0);
    expect(flightAt(flight, 0)).toMatchObject({ focusX: 0, radius: 500 });
    const middle = flightAt(flight, flight.duration / 2);
    expect(middle.radius).toBeGreaterThan(350);
    expect(flightAt(flight, flight.duration)).toMatchObject({ focusX: 1000, radius: 200 });
    expect(flightDone(flight, flight.duration)).toBe(true);
    expect(planFlight(start, start).hop).toBe(0);
  });

  it("frames a box so all of it fits, further away on a tall narrow screen", () => {
    const box = { minX: -100, maxX: 100, minZ: -50, maxZ: 50 };
    const wide = frameBox(box, 45, 16 / 9);
    const narrow = frameBox(box, 45, 9 / 16);
    expect(wide.focusX).toBe(0);
    expect(narrow.radius).toBeGreaterThan(wide.radius);
  });
});
