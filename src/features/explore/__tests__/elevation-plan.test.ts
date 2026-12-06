import { describe, expect, it } from "vitest";
import { signedArea } from "../elevation/outline";
import { SAMPLE_ELEVATION } from "../elevation/sample";
import type { ElevationDescription } from "../elevation/schema";
import {
  floorBottom,
  floorHeight,
  planElevation,
  type ElevationGlass,
  type ElevationPlan,
  type Local,
} from "../plan/elevation";
import { FLOOR_HEIGHT, GROUND_FLOOR_HEIGHT } from "../plan/shape";

const SAMPLE = planElevation(SAMPLE_ELEVATION, 3, "sample");

/** The glass of one side and floor. */
function glassOf(plan: ElevationPlan, side: number, floor?: number): ElevationGlass[] {
  return plan.glass.filter(
    (pane) => pane.side === side && (floor === undefined || pane.floor === floor),
  );
}

/** Where a point is against a side: how far along it, and how far out of its wall. */
function againstSide(plan: ElevationPlan, sideNumber: number, point: Local) {
  const side = plan.sides.find((one) => one.number === sideNumber);
  const start = side?.points[0] ?? { east: 0, south: 0 };
  const end = side?.points.at(-1) ?? start;
  const length = Math.hypot(end.east - start.east, end.south - start.south) || 1;
  const along = {
    east: (end.east - start.east) / length,
    south: (end.south - start.south) / length,
  };
  // Outwards in the tower's frame: the side runs anticlockwise seen from above with south down the page.
  const out = { east: -along.south, south: along.east };
  const east = point.east - start.east;
  const south = point.south - start.south;
  return {
    along: east * along.east + south * along.south,
    out: east * out.east + south * out.south,
    length,
  };
}

/** The rectangle of the sample with other options. */
function withChanges(change: Partial<ElevationDescription>): ElevationDescription {
  return { ...SAMPLE_ELEVATION, ...change };
}

describe("building pieces from a description", () => {
  it("takes its height from the project's floors and its size from the outline", () => {
    expect(SAMPLE.width).toBe(14);
    expect(SAMPLE.depth).toBe(18);
    expect(SAMPLE.floors).toBe(3);
    expect(SAMPLE.stilt).toBe(true);
    expect(SAMPLE.base).toBe(GROUND_FLOOR_HEIGHT);
    expect(SAMPLE.top).toBeCloseTo(GROUND_FLOOR_HEIGHT + 3 * FLOOR_HEIGHT, 6);
    const taller = planElevation(SAMPLE_ELEVATION, 7, "sample");
    expect(taller.top).toBeCloseTo(GROUND_FLOOR_HEIGHT + 7 * FLOOR_HEIGHT, 6);
    expect(new Set(taller.glass.map((pane) => pane.floor))).toEqual(
      new Set([0, 1, 2, 3, 4, 5, 6, 7]),
    );
  });

  it("puts every window on its own side's wall, inside its floor", () => {
    for (const pane of SAMPLE.glass) {
      if (pane.side === 0) continue; // the lobby's door under the stilts
      const place = againstSide(SAMPLE, pane.side, pane);
      expect(place.along).toBeGreaterThan(0);
      expect(place.along).toBeLessThan(place.length);
      expect(place.out).toBeGreaterThan(0);
      expect(place.out).toBeLessThan(2);
      expect(pane.up).toBeGreaterThanOrEqual(floorBottom(pane.floor) - 1e-9);
      expect(pane.up + pane.height).toBeLessThanOrEqual(
        floorBottom(pane.floor) + floorHeight(pane.floor) + 1e-9,
      );
    }
  });

  it("faces each side's parts out of its wall", () => {
    const turns = [1, 2, 3, 4].map((side) => glassOf(SAMPLE, side)[0]?.turn ?? Number.NaN);
    expect(turns[0]).toBeCloseTo(0, 6);
    expect(turns[1]).toBeCloseTo(Math.PI / 2, 6);
    expect(Math.abs(turns[2] ?? 0)).toBeCloseTo(Math.PI, 6);
    expect(turns[3]).toBeCloseTo(-Math.PI / 2, 6);
  });

  it("draws the front's bays in order, with the top floor's own row", () => {
    // Floor 1: the small window, two french windows in the balcony frame, the window in the boards.
    const first = glassOf(SAMPLE, 1, 1)
      .map((pane) => againstSide(SAMPLE, 1, pane).along)
      .sort((one, two) => one - two);
    expect(first).toHaveLength(4);
    expect(first[0]).toBeCloseTo(1.5, 6);
    expect(first.slice(1, 3).every((along) => along > 3 && along < 10.5)).toBe(true);
    expect(first[3]).toBeCloseTo(12.25, 6);
    // The top floor: the box's window, the recessed balcony's door, the window in the boards.
    const top = glassOf(SAMPLE, 1, 3)
      .map((pane) => againstSide(SAMPLE, 1, pane).along)
      .sort((one, two) => one - two);
    expect(top).toHaveLength(3);
    expect(top[0]).toBeCloseTo(3, 6);
    expect(top[1]).toBeCloseTo(8.25, 6);
    // The box sticks out 1.2 m, so its window is in front of it.
    const boxWindow = glassOf(SAMPLE, 1, 3).find(
      (pane) => Math.abs(againstSide(SAMPLE, 1, pane).along - 3) < 1e-6,
    );
    expect(boxWindow && againstSide(SAMPLE, 1, boxWindow).out).toBeGreaterThan(1.2);
  });

  it("gives a side the description leaves out plain wall with windows spread evenly", () => {
    for (const [side, count] of [
      [2, 6],
      [3, 4],
    ] as const) {
      for (let floor = 1; floor <= 3; floor += 1) {
        const along = glassOf(SAMPLE, side, floor)
          .map((pane) => againstSide(SAMPLE, side, pane).along)
          .sort((first, second) => first - second);
        expect(along).toHaveLength(count);
        const gaps = along.slice(1).map((value, index) => value - (along[index] ?? 0));
        for (const gap of gaps) expect(gap).toBeCloseTo(gaps[0] ?? 0, 6);
      }
    }
  });

  it("lights some windows in the evening, always the same ones for the same seed", () => {
    const lit = SAMPLE.glass.filter((pane) => pane.lit).length;
    expect(lit).toBeGreaterThan(SAMPLE.glass.length * 0.2);
    expect(lit).toBeLessThan(SAMPLE.glass.length * 0.8);
    const again = planElevation(SAMPLE_ELEVATION, 3, "sample");
    expect(again.glass.map((pane) => pane.lit)).toEqual(SAMPLE.glass.map((pane) => pane.lit));
    const other = planElevation(SAMPLE_ELEVATION, 3, "another tower");
    expect(other.glass.map((pane) => pane.lit)).not.toEqual(SAMPLE.glass.map((pane) => pane.lit));
  });

  it("stands the sample on stilt columns with cars under it, round a lobby", () => {
    const columns = SAMPLE.columns;
    expect(
      columns.every((column) => column.up === 0 && column.height === GROUND_FLOOR_HEIGHT),
    ).toBe(true);
    expect(columns.length).toBeGreaterThanOrEqual(4);
    for (const corner of [
      [-7, -9],
      [7, -9],
      [7, 9],
      [-7, 9],
    ] as const) {
      expect(
        columns.some(
          (column) =>
            Math.abs(column.east - corner[0]) < 0.6 && Math.abs(column.south - corner[1]) < 0.6,
        ),
      ).toBe(true);
    }
    expect(SAMPLE.cars.length).toBeGreaterThanOrEqual(3);
    for (const car of SAMPLE.cars) {
      expect(Math.abs(car.east)).toBeLessThan(7);
      expect(Math.abs(car.south)).toBeLessThan(9);
    }
    // The lobby's glass door, lit.
    expect(SAMPLE.glass.some((pane) => pane.side === 0 && pane.floor === 0 && pane.lit)).toBe(true);
  });

  it("gives a closed ground floor windows and a glass entrance on the front", () => {
    const closed = planElevation(withChanges({ ground: { stilt: false } }), 3);
    expect(closed.base).toBe(0);
    expect(closed.cars).toHaveLength(0);
    const ground = closed.glass.filter((pane) => pane.floor === 0);
    expect(new Set(ground.map((pane) => pane.side))).toEqual(new Set([1, 2, 3, 4]));
    expect(glassOf(closed, 1, 0).some((pane) => pane.height === 3 && pane.width === 3)).toBe(true);
  });

  it("draws the overhanging parapet round the roof, and planters along the front", () => {
    const bands = SAMPLE.strips.filter((strip) => strip.colour === "white");
    expect(bands.length).toBeGreaterThanOrEqual(8);
    expect(bands.some((strip) => strip.from === SAMPLE.top - 0.5)).toBe(true);
    expect(bands.some((strip) => strip.to === SAMPLE.top + 1)).toBe(true);
    expect(SAMPLE.plants.length).toBeGreaterThan(5);
    for (const plant of SAMPLE.plants) {
      expect(plant.up).toBeCloseTo(SAMPLE.top + 0.55, 6);
      expect(plant.south).toBeGreaterThan(7);
    }
  });

  it("stops a wing lower: its blocks, walls and roof edge", () => {
    const winged = planElevation(
      withChanges({ wings: [{ across: [0, 4], back: [0, 18], floorsLower: 1 }] }),
      3,
    );
    const area = (plan: ElevationPlan) =>
      plan.blocks.reduce(
        (sum, block) =>
          sum +
          Math.abs(signedArea(block.points.map((point) => [point.east, point.south] as const))),
        0,
      );
    expect(area(winged)).toBeCloseTo(14 * 18, 6);
    expect(winged.blocks.some((block) => block.floors === 2)).toBe(true);
    // The left side (side 4) is all wing: nothing on its top floor.
    expect(glassOf(winged, 4, 3)).toHaveLength(0);
    expect(glassOf(winged, 4, 2).length).toBeGreaterThan(0);
    // The front keeps its top floor only right of the wing.
    for (const pane of glassOf(winged, 1, 3))
      expect(againstSide(winged, 1, pane).along).toBeGreaterThan(4);
    // The roof edge comes down with the wing.
    const lowRoof = floorBottom(2) + floorHeight(2);
    expect(winged.strips.some((strip) => Math.abs(strip.from - (lowRoof - 0.5)) < 1e-9)).toBe(true);
  });

  it("draws every outline shape, a courtyard's inner walls facing into the court and a curved side", () => {
    const court = planElevation(
      {
        version: 1,
        outline: { shape: "courtyard", width: 30, depth: 30, courtWidth: 10, courtDepth: 10 },
      },
      4,
    );
    expect(court.sides).toHaveLength(8);
    const inner = glassOf(court, 5);
    expect(inner.length).toBeGreaterThan(0);
    // The court's front wall faces back (north), into the court.
    for (const pane of inner) expect(Math.abs(pane.turn)).toBeCloseTo(Math.PI, 6);
    const curved = planElevation(
      {
        version: 1,
        outline: {
          shape: "points",
          points: [
            [0, 0],
            [16, 0, 2],
            [16, 14],
            [0, 14],
          ],
        },
      },
      2,
    );
    // Side 2 bows out by up to 2 m: its windows stand beyond the straight line between its corners.
    const bowed = glassOf(curved, 2, 1).map((pane) => againstSide(curved, 2, pane).out);
    expect(Math.max(...bowed)).toBeGreaterThan(1.5);
    for (const shape of [
      { shape: "L", width: 20, depth: 16, cutWidth: 8, cutDepth: 6 },
      { shape: "U", width: 24, depth: 18, cutWidth: 8, cutDepth: 8, open: "front" },
      { shape: "T", width: 24, depth: 20, stemWidth: 10, barDepth: 8 },
      { shape: "cut-corners", width: 20, depth: 16, cut: 3 },
    ] as const) {
      const plan = planElevation({ version: 1, outline: shape }, 5);
      const numbers = [
        ...plan.solids,
        ...plan.glass,
        ...plan.skins,
        ...plan.rails,
        ...plan.lights,
      ].flatMap((part) => [part.east, part.south, part.up, part.turn, part.width, part.height]);
      expect(numbers.every(Number.isFinite), shape.shape).toBe(true);
      expect(plan.glass.length).toBeGreaterThan(0);
    }
  });

  it("uses every part of the first set in the sample", () => {
    const skins = new Set(SAMPLE.skins.map((part) => part.skin));
    expect(skins).toEqual(new Set(["boards-horizontal", "screen-tree"]));
    expect(SAMPLE.rails.length).toBeGreaterThan(0);
    // Two wall lights beside the window in the teak boards, on each of the three floors.
    expect(SAMPLE.lights).toHaveLength(2 * 3);
    expect(SAMPLE.compound).toEqual({ wall: true, gate: "slats" });
    expect(SAMPLE.colours).toEqual({
      body: "warm-grey",
      trim: "white",
      accent: "charcoal",
      wood: "teak",
    });
  });
});
