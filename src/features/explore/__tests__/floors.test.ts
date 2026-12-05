import { describe, expect, it } from "vitest";
import {
  floorBase,
  floorMarks,
  floorState,
  floorTower,
  slabHeight,
  stackHeight,
} from "../plan/floors";
import { planSite } from "../plan/shape";
import { SAMPLE_PROJECTS } from "../sample";
import type { ExploreFloor } from "../types";

const floor = (number: number, available: number, hold = 0, sold = 0): ExploreFloor => ({
  floor: number,
  available,
  hold,
  sold,
  bhk: [2],
  areaMinSqft: 1000,
  areaMaxSqft: 1200,
  facings: ["East"],
});

describe("UT-explore-floors: a project's floors (ADR-235, plan section 2.3)", () => {
  it("draws free flats first, then on hold, then sold, and none where no flat is known", () => {
    expect(floorState(floor(1, 2, 1, 1))).toBe("free");
    expect(floorState(floor(1, 0, 1, 1))).toBe("hold");
    expect(floorState(floor(1, 0, 0, 3))).toBe("sold");
    expect(floorState(floor(1, 0, 0, 0))).toBe("none");
  });

  it("gives one mark per floor from the ground floor to the top, higher when the units say so", () => {
    const marks = floorMarks([floor(2, 1), floor(5, 0, 0, 4)], 3);
    expect(marks.map((mark) => mark.floor)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(marks[2]).toEqual({ floor: 2, state: "free", available: 1, total: 1 });
    expect(marks[5]).toMatchObject({ state: "sold", total: 4 });
    expect(marks[1]).toMatchObject({ state: "none", total: 0 });
  });

  it("stacks the floors apart, the ground floor on the ground", () => {
    expect(floorBase(0)).toBe(0);
    expect(floorBase(2)).toBeGreaterThan(floorBase(1) + slabHeight(1));
    const marks = floorMarks([], 4);
    expect(stackHeight(marks)).toBeCloseTo(floorBase(4) + slabHeight(4), 5);
  });

  it("opens on the project's tallest tower, and villas have none", () => {
    const towers = SAMPLE_PROJECTS.find((project) => project.slug === "sample-sea-breeze");
    const villas = SAMPLE_PROJECTS.find((project) => project.propertyType === "villa");
    if (!towers || !villas) throw new Error("sample projects changed");
    const plan = planSite(towers);
    expect(floorTower(plan)?.floors).toBe(Math.max(...plan.towers.map((tower) => tower.floors)));
    expect(floorTower(planSite(villas))).toBeNull();
  });
});
