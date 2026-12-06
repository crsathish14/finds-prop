import { describe, expect, it } from "vitest";
import { builderColours, planSite, sideForAcres, siteKindOf } from "../plan/shape";
import { SAMPLE_PROJECTS } from "../sample";
import type { ExploreProject } from "../types";

const sample = (slug: string): ExploreProject => {
  const found = SAMPLE_PROJECTS.find((one) => one.slug === slug);
  if (!found) throw new Error(slug);
  return found;
};

describe("UT-explore-shape: what each kind of project is drawn as (ADR-234)", () => {
  it("draws each property type as its kind of site, and an unknown one as an apartment", () => {
    expect(siteKindOf("flat")).toBe("apartment");
    expect(siteKindOf("villa")).toBe("villa");
    expect(siteKindOf("co_working")).toBe("co_working");
    expect(siteKindOf(null)).toBe("apartment");
  });

  it("gives the same plan for the same project every time", () => {
    const project = sample("sample-sea-breeze");
    expect(planSite(project)).toEqual(planSite(project));
  });

  it("draws towers with their floors, a wall, the listed pool and parked cars", () => {
    const plan = planSite(sample("sample-sea-breeze"));
    expect(plan.kind).toBe("apartment");
    expect(plan.towers).toHaveLength(3);
    expect(plan.towers.every((tower) => tower.floors === 18 && !tower.glass)).toBe(true);
    expect(plan.boundary).toBe("wall");
    expect(plan.amenities.map((amenity) => amenity.kind)).toContain("pool");
    expect(plan.cars.length).toBeGreaterThan(0);
    expect(plan.guessed).toBe(false);
    // Every tower stands inside the site.
    for (const tower of plan.towers) {
      expect(Math.abs(tower.east) + tower.width / 2).toBeLessThanOrEqual(plan.width / 2);
      expect(Math.abs(tower.south) + tower.depth / 2).toBeLessThanOrEqual(plan.depth / 2);
    }
  });

  it("has no pool when the list names none, and marks a guessed tower", () => {
    const plan = planSite({
      ...sample("sample-sea-breeze"),
      towerCount: null,
      floorCount: null,
      totalUnits: 30,
      amenities: ["Security", "Lift"],
    });
    expect(plan.towers).toHaveLength(1);
    expect(plan.amenities).toEqual([]);
    expect(plan.guessed).toBe(true);
  });

  it("draws villas in rows facing a road, at most 24", () => {
    const plan = planSite(sample("sample-palm-court"));
    expect(plan.kind).toBe("villa");
    expect(plan.villas).toHaveLength(14);
    expect(plan.roads.length).toBeGreaterThan(0);
    expect(planSite({ ...sample("sample-palm-court"), totalUnits: 200 }).villas).toHaveLength(24);
  });

  it("draws a fenced plot layout with numbered plots, at most 60", () => {
    const plan = planSite(sample("sample-green-acres"));
    expect(plan.kind).toBe("plot");
    expect(plan.boundary).toBe("fence");
    expect(plan.plots).toHaveLength(36);
    expect(plan.plots.map((plot) => plot.number)).toEqual(
      Array.from({ length: 36 }, (_, index) => index + 1),
    );
    expect(planSite({ ...sample("sample-green-acres"), totalUnits: 500 }).plots).toHaveLength(60);
  });

  it("draws an office as a glass tower, a co-working block low, and empty land fenced", () => {
    const office = planSite(sample("sample-tech-park"));
    expect(office.towers).toEqual([expect.objectContaining({ glass: true, floors: 14 })]);
    const hub = planSite(sample("sample-hub"));
    expect(hub.lowBlock).toMatchObject({ floors: 2 });
    const land = planSite(sample("sample-open-land"));
    expect(land).toMatchObject({ kind: "vacant_land", boundary: "fence", towers: [], villas: [] });
  });

  it("adds a crane while under construction, a site board for a new launch, nothing when ready", () => {
    expect(planSite(sample("sample-palm-court")).crane).not.toBeNull();
    expect(planSite(sample("sample-green-acres")).board).not.toBeNull();
    const ready = planSite(sample("sample-sea-breeze"));
    expect(ready.crane).toBeNull();
    expect(ready.board).toBeNull();
  });

  it("gives every project of a builder the same colours", () => {
    expect(planSite(sample("sample-sea-breeze")).wallColour).toBe(
      planSite(sample("sample-palm-court")).wallColour,
    );
    expect(builderColours("x")).toEqual(builderColours("x"));
  });

  it("sizes land from its acres, squeezed within limits", () => {
    expect(sideForAcres(null, 50, 30, 120)).toBe(50);
    expect(sideForAcres(0.1, 50, 30, 120)).toBe(30);
    expect(sideForAcres(1000, 50, 30, 120)).toBe(120);
  });
});
