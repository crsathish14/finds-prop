import { InstancedMesh, type Object3D } from "three";
import { describe, expect, it } from "vitest";
import { LAMP_SIDE, LAMP_SPACING, streetLamps } from "../plan/lamps";
import { planCity, type CityPlan } from "../plan/world";
import { QUALITY, type QualitySettings } from "../quality";
import { SAMPLE_CHENNAI } from "../sample";
import { readPalette } from "../scene/colours";
import { lampKit, POOL_ORDER } from "../scene/kits/lamp";
import {
  facadeBox,
  GLOW_TILE,
  LIT_SHARE,
  litWindows,
  makeKitbag,
  spotValues,
} from "../scene/materials";
import { drawWorld } from "../scene/world";

/** A plan with nothing but the given ground lines, sea and sites. */
function bare(overrides: Partial<CityPlan>): CityPlan {
  return {
    city: null,
    middle: { latitude: 0, longitude: 0 },
    sites: [],
    unplaced: [],
    lines: [],
    sea: null,
    land: null,
    areas: [],
    builders: [],
    trees: [],
    bounds: { minX: -500, maxX: 500, minZ: -500, maxZ: 500 },
    groundRadius: 600,
    ...overrides,
  } as CityPlan;
}

const STRAIGHT = bare({
  lines: [
    {
      kind: "road",
      points: [
        { east: 0, south: 0 },
        { east: 400, south: 0 },
      ],
    },
  ],
});

/** Every instanced part in a drawn world, by name, with how many copies it has. */
function parts(root: Object3D): Map<string, InstancedMesh> {
  const found = new Map<string, InstancedMesh>();
  root.traverse((object) => {
    if (object instanceof InstancedMesh) found.set(object.name, object);
  });
  return found;
}

function draw(quality: QualitySettings, evening: boolean, plan: CityPlan) {
  const bag = makeKitbag(readPalette(null), { evening: evening && quality.evening });
  return { bag, world: drawWorld(plan, bag, quality) };
}

describe("UT-explore-evening: lit windows and street lights on strong devices (plan step 7)", () => {
  it("draws the evening only at the strong level", () => {
    expect(QUALITY.strong.evening).toBe(true);
    expect(QUALITY.normal.evening).toBe(false);
    expect(QUALITY.weak.evening).toBe(false);
    expect(lampKit.levels).toEqual(["strong"]);
  });

  it("puts a lamp every spacing along a road, on alternate sides, its arm reaching over the road", () => {
    const lamps = streetLamps(STRAIGHT);
    expect(lamps).toHaveLength(Math.floor((400 - LAMP_SPACING / 2) / LAMP_SPACING) + 1);
    lamps.forEach((lamp, index) => {
      expect(lamp.east).toBeCloseTo(LAMP_SPACING / 2 + index * LAMP_SPACING);
      expect(Math.abs(lamp.south)).toBeCloseTo(LAMP_SIDE);
      // The arm points back across to the middle of the road.
      expect(Math.sign(lamp.towardSouth)).toBe(-Math.sign(lamp.south));
      expect(Math.hypot(lamp.towardEast, lamp.towardSouth)).toBeCloseTo(1);
    });
    expect(Math.sign(lamps[0]?.south ?? 0)).toBe(-Math.sign(lamps[1]?.south ?? 0));
  });

  it("keeps lamps out of the sea and off the sites, and ignores rivers and the coast", () => {
    const sea = [
      { east: 200, south: -100 },
      { east: 600, south: -100 },
      { east: 600, south: 100 },
      { east: 200, south: 100 },
    ];
    expect(streetLamps({ ...STRAIGHT, sea }).every((lamp) => lamp.east < 200)).toBe(true);
    const site = { east: 100, south: 0, plan: { width: 60, depth: 60 } };
    const clear = streetLamps({ ...STRAIGHT, sites: [site] as unknown as CityPlan["sites"] });
    expect(clear.every((lamp) => Math.abs(lamp.east - 100) >= 32)).toBe(true);
    const river = bare({ lines: [{ kind: "river", points: STRAIGHT.lines[0]?.points ?? [] }] });
    expect(streetLamps(river)).toHaveLength(0);
  });

  it("gives the same lit windows for the same builder, about the planned share, the bottom-left always lit", () => {
    const one = litWindows("glow-flats-1-2");
    expect(litWindows("glow-flats-1-2")).toEqual(one);
    expect(litWindows("glow-flats-3-0")).not.toEqual(one);
    expect(one).toHaveLength(GLOW_TILE);
    expect(one[GLOW_TILE - 1]?.[0]).toBe(true);
    let lit = 0;
    let all = 0;
    for (let seed = 0; seed < 40; seed += 1) {
      for (const row of litWindows(`seed-${seed}`)) {
        lit += row.filter(Boolean).length;
        all += row.length;
      }
    }
    expect(lit / all).toBeGreaterThan(LIT_SHARE - 0.08);
    expect(lit / all).toBeLessThan(LIT_SHARE + 0.08);
  });

  it("shifts a tower's windows by whole bays and floors, so the day picture is unchanged", () => {
    const plain = facadeBox(18, 30, 14, 10).getAttribute("uv");
    const shifted = facadeBox(18, 30, 14, 10, 37).getAttribute("uv");
    let moved = 0;
    for (let index = 0; index < plain.count; index += 1) {
      for (const read of ["getX", "getY"] as const) {
        const difference = shifted[read](index) - plain[read](index);
        expect(difference).toBeCloseTo(Math.round(difference));
        if (Math.round(difference) !== 0) moved += 1;
      }
    }
    expect(moved).toBeGreaterThan(0);
  });

  it("draws street lights and glowing windows in the evening, and the plain day otherwise", () => {
    const city = planCity(SAMPLE_CHENNAI, "chennai");
    expect(streetLamps(city).length).toBeGreaterThan(0);

    const evening = draw(QUALITY.strong, true, city);
    const lit = parts(evening.world.root);
    expect(lit.get("lamp-post")?.count).toBe(streetLamps(city).length);
    expect(lit.get("lamp-pool")?.renderOrder).toBe(POOL_ORDER);
    expect(lit.get("lamp-pool")?.castShadow).toBe(false);
    expect(evening.bag.evening).toBe(true);

    for (const [quality, asked] of [
      [QUALITY.strong, false],
      [QUALITY.normal, true],
      [QUALITY.weak, true],
    ] as const) {
      const day = draw(quality, asked, city);
      expect(day.bag.evening).toBe(false);
      expect(parts(day.world.root).has("lamp-post")).toBe(false);
    }
  });

  it("makes the pool of light a soft spot: full in the middle, nothing at the edge", () => {
    const size = 16;
    const values = spotValues(size);
    const at = (column: number, row: number) => values[(row * size + column) * 4] ?? -1;
    expect(at(8, 8)).toBeGreaterThan(200);
    expect(at(0, 0)).toBe(0);
    expect(at(8, 8)).toBeGreaterThan(at(12, 8));
    expect(at(12, 8)).toBeGreaterThan(at(15, 8));
  });
});
