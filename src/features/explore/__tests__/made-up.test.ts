import { describe, expect, it } from "vitest";
import { madeUpCity } from "../made-up";
import { planCity } from "../plan/world";

describe("UT-explore-made-up-city: what a guest sees behind the sign-in (ADR-235, D1)", () => {
  it("carries no names, places or real ids", () => {
    const projects = madeUpCity("madurai");
    expect(projects.length).toBeGreaterThan(20);
    for (const project of projects) {
      expect(project.name).toBe("");
      expect(project.builderName).toBe("");
      expect(project.locality).toBe("");
      expect(project.id).toMatch(/^00000000-0000-4000-d000-/);
    }
  });

  it("stands around the city's own middle, so its ground is drawn", () => {
    const plan = planCity(madeUpCity("madurai"), "madurai");
    expect(plan.sites.length).toBeGreaterThan(20);
    expect(plan.areas).toEqual([]);
    expect(plan.middle.latitude).toBeGreaterThan(9.6);
    expect(plan.middle.latitude).toBeLessThan(10.2);
  });
});
