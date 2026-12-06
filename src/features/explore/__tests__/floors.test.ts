import { describe, expect, it } from "vitest";
import {
  floorBase,
  floorMarks,
  floorState,
  floorTower,
  floorsWithin,
  givenTopFloor,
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

  it("stops at a given G + N and leaves out the units above it (owner, 6 Dec 2026)", () => {
    // Marina Skyview on dev: G + 3, its mock flats on floors 1 to 9.
    const units = [1, 2, 3, 4, 9].map((number) => floor(number, 1));
    const marks = floorMarks(units, 3, 3);
    expect(marks.map((mark) => mark.floor)).toEqual([0, 1, 2, 3]);
    expect(marks.filter((mark) => mark.state === "free")).toHaveLength(3);
    expect(marks.reduce((sum, mark) => sum + mark.total, 0)).toBe(3);
  });

  it("keeps a given G + N as the top even with fewer units or a shorter drawn tower", () => {
    expect(floorMarks([floor(1, 2)], 60, 120)).toHaveLength(121);
    expect(floorMarks([], 12, 5).map((mark) => mark.floor)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(floorMarks([floor(5, 0, 0, 2)], 5, 5).at(-1)).toMatchObject({ floor: 5, state: "sold" });
  });

  it("lets the units decide while G + N is blank", () => {
    expect(floorMarks([floor(9, 1)], 3, null)).toHaveLength(10);
    expect(floorMarks([floor(9, 1)], 3)).toHaveLength(10);
  });

  it("reads G + N only when it is a positive number, and filters the floors the same way", () => {
    expect(givenTopFloor(3)).toBe(3);
    expect(givenTopFloor(null)).toBeNull();
    expect(givenTopFloor(undefined)).toBeNull();
    expect(givenTopFloor(0)).toBeNull();
    const units = [floor(2, 1), floor(4, 1)];
    expect(floorsWithin(units, 3).map((one) => one.floor)).toEqual([2]);
    expect(floorsWithin(units, null)).toBe(units);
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
