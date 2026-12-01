import { describe, expect, it } from "vitest";
import { distanceKm, nearestPlace, orderNearPlaces, type NearCandidate } from "../near-places";

// UT-ai-near-places (owner decisions of 28 Nov 2026, AI_NEARBY_PLACES_PLAN.md part C): the distance, the nearest
// place and the page order of a search near several places. Positions are made up.

const GUINDY = { lat: 13.0067, lng: 80.2206 };
const VADAPALANI = { lat: 13.0501, lng: 80.2121 };

const candidate = (key: string, place: number, km: number): NearCandidate<string> => ({
  item: key,
  key,
  place,
  km,
});

const keys = (ordered: readonly NearCandidate<string>[]) => ordered.map((entry) => entry.key);

describe("UT-ai-near-places: distance", () => {
  it("measures along the earth's surface in kilometres", () => {
    expect(distanceKm(GUINDY, GUINDY)).toBe(0);
    // Guindy to Vadapalani is a little under 5 km as the crow flies.
    expect(distanceKm(GUINDY, VADAPALANI)).toBeGreaterThan(4.5);
    expect(distanceKm(GUINDY, VADAPALANI)).toBeLessThan(5.2);
    expect(distanceKm(GUINDY, VADAPALANI)).toBeCloseTo(distanceKm(VADAPALANI, GUINDY), 9);
  });

  it("finds the nearest place, or none when there is no place", () => {
    const places = [
      { name: "A", ...VADAPALANI },
      { name: "B", ...GUINDY },
    ];
    expect(nearestPlace({ lat: 13.008, lng: 80.221 }, places)?.place).toBe(1);
    expect(nearestPlace({ lat: 13.049, lng: 80.212 }, places)?.place).toBe(0);
    expect(nearestPlace(GUINDY, [])).toBeNull();
  });
});

describe("UT-ai-near-places: the page order", () => {
  it("gives at most two per place on a page, the place with the nearest home first", () => {
    const ordered = orderNearPlaces(
      [
        candidate("a1", 0, 0.5),
        candidate("a2", 0, 0.6),
        candidate("a3", 0, 0.7),
        candidate("b1", 1, 0.8),
        candidate("b2", 1, 1.1),
        candidate("b3", 1, 1.2),
        candidate("c1", 2, 0.9),
        candidate("c2", 2, 1.9),
        candidate("c3", 2, 2.0),
      ],
      6,
    );
    expect(keys(ordered).slice(0, 6)).toEqual(["a1", "b1", "c1", "a2", "b2", "c2"]);
    expect(keys(ordered).slice(6)).toEqual(["a3", "b3", "c3"]);
  });

  it("fills a page to six with the nearest left when fewer than three places have homes", () => {
    const ordered = orderNearPlaces(
      [
        candidate("a1", 0, 0.5),
        candidate("a2", 0, 0.6),
        candidate("a3", 0, 0.7),
        candidate("a4", 0, 3.0),
        candidate("b1", 1, 0.8),
        candidate("b2", 1, 1.1),
        candidate("b3", 1, 2.5),
      ],
      6,
    );
    expect(keys(ordered).slice(0, 6)).toEqual(["a1", "b1", "a2", "b2", "a3", "b3"]);
    expect(keys(ordered).slice(6)).toEqual(["a4"]);
  });

  it("keeps the two-per-place rule on every later page", () => {
    const many = [
      ...[1, 2, 3, 4, 5].map((step) => candidate(`a${step}`, 0, step / 10)),
      ...[1, 2, 3, 4, 5].map((step) => candidate(`b${step}`, 1, 1 + step / 10)),
      ...[1, 2, 3, 4, 5].map((step) => candidate(`c${step}`, 2, 2 + step / 10)),
    ];
    const ordered = keys(orderNearPlaces(many, 6));
    expect(ordered).toHaveLength(15);
    expect(ordered.slice(6, 12)).toEqual(["a3", "b3", "c3", "a4", "b4", "c4"]);
    expect(ordered.slice(12)).toEqual(["a5", "b5", "c5"]);
  });

  it("counts a home given twice once, and gives nothing for nothing", () => {
    expect(keys(orderNearPlaces([candidate("a1", 0, 0.5), candidate("a1", 1, 0.9)], 6))).toEqual([
      "a1",
    ]);
    expect(orderNearPlaces([], 6)).toEqual([]);
  });
});
