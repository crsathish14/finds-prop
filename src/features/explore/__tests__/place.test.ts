import { describe, expect, it } from "vitest";
import {
  boundsOf,
  metresFrom,
  middleOf,
  nudgeApart,
  placeOf,
  squeezeDistance,
} from "../plan/place";

describe("UT-explore-place: a latitude and longitude become a place in the scene (ADR-234)", () => {
  const middle = { latitude: 12.95, longitude: 80.2 };

  it("measures metres east as x and north as minus z", () => {
    const east = metresFrom(middle, { latitude: 12.95, longitude: 80.21 });
    expect(east.east).toBeGreaterThan(1000);
    expect(Math.abs(east.south)).toBeLessThan(1e-6);
    const north = metresFrom(middle, { latitude: 12.96, longitude: 80.2 });
    expect(north.south).toBeCloseTo(-1105.7, 0);
  });

  it("takes the mean of the points as the middle, and the fallback when there are none", () => {
    expect(
      middleOf(
        [
          { latitude: 10, longitude: 80 },
          { latitude: 12, longitude: 82 },
        ],
        middle,
      ),
    ).toEqual({
      latitude: 11,
      longitude: 81,
    });
    expect(middleOf([], middle)).toBe(middle);
  });

  it("squeezes far distances more than near ones, and keeps the order", () => {
    const near = squeezeDistance(1000);
    const far = squeezeDistance(20000);
    expect(far).toBeGreaterThan(near);
    expect(far / 20000).toBeLessThan(near / 1000);
    // A whole city 37 km across fits within about 450 scene metres of the middle.
    expect(squeezeDistance(18500)).toBeLessThan(450);
  });

  it("keeps a place's direction from the middle", () => {
    const place = placeOf(middle, { latitude: 12.9, longitude: 80.25 });
    expect(place.east).toBeGreaterThan(0);
    expect(place.south).toBeGreaterThan(0);
  });

  it("nudges overlapping sites apart until they keep their gap, the same way every time", () => {
    const sites = [
      { id: "a", east: 0, south: 0, radius: 20 },
      { id: "b", east: 5, south: 0, radius: 20 },
      { id: "c", east: 5, south: 0, radius: 10 },
    ];
    const once = nudgeApart(sites, 6);
    const again = nudgeApart(sites, 6);
    expect(once).toEqual(again);
    for (let first = 0; first < once.length; first += 1) {
      for (let second = first + 1; second < once.length; second += 1) {
        const one = once[first];
        const other = once[second];
        if (!one || !other) throw new Error("a site is missing");
        expect(Math.hypot(one.east - other.east, one.south - other.south)).toBeGreaterThanOrEqual(
          one.radius + other.radius + 6 - 0.1,
        );
      }
    }
    // The input is not changed.
    expect(sites[1]).toEqual({ id: "b", east: 5, south: 0, radius: 20 });
  });

  it("splits two sites in the very same place", () => {
    const [one, other] = nudgeApart([
      { id: "a", east: 0, south: 0, radius: 10 },
      { id: "b", east: 0, south: 0, radius: 10 },
    ]);
    if (!one || !other) throw new Error("two sites expected");
    expect(Math.hypot(one.east - other.east, one.south - other.south)).toBeGreaterThan(20);
  });

  it("gives the box round the sites, and a default box for none", () => {
    expect(boundsOf([{ id: "a", east: 10, south: -5, radius: 5 }])).toEqual({
      minX: 5,
      maxX: 15,
      minZ: -10,
      maxZ: 0,
    });
    expect(boundsOf([])).toEqual({ minX: -100, maxX: 100, minZ: -100, maxZ: 100 });
  });
});
