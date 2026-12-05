import { describe, expect, it } from "vitest";
import { cityKeyOf } from "../plan/cities";
import { densify, distanceToLine, planCity } from "../plan/world";
import { SAMPLE_PROJECTS } from "../sample";

describe("UT-explore-world: the plan of a whole city (ADR-234)", () => {
  const plan = planCity(SAMPLE_PROJECTS, "chennai");

  it("places every project with a map point and leaves out the one without", () => {
    expect(plan.sites).toHaveLength(8);
    expect(plan.unplaced.map((project) => project.slug)).toEqual(["sample-no-pin"]);
  });

  it("keeps sites apart", () => {
    for (const one of plan.sites) {
      for (const other of plan.sites) {
        if (one === other) continue;
        expect(Math.hypot(one.east - other.east, one.south - other.south)).toBeGreaterThan(
          one.plan.radius + other.plan.radius,
        );
      }
    }
  });

  it("puts one area name per locality at the middle of its projects", () => {
    const perungudi = plan.areas.find((area) => area.name === "Perungudi");
    expect(perungudi).toMatchObject({ projects: 2, builders: 1 });
    const sites = plan.sites.filter((site) => site.project.locality === "Perungudi");
    expect(perungudi?.east).toBeCloseTo(((sites[0]?.east ?? 0) + (sites[1]?.east ?? 0)) / 2, 5);
  });

  it("gives one mark per builder over their tallest project, with their areas and the sponsored flag", () => {
    expect(plan.builders).toHaveLength(4);
    const builderA = plan.builders.find((mark) => mark.builderName === "Sample Builder A");
    expect(builderA?.anchorProjectId).toBe(SAMPLE_PROJECTS[0]?.id);
    expect(builderA?.projectIds).toHaveLength(2);
    expect(builderA?.featured).toBe(true);
    expect(plan.builders.find((mark) => mark.builderName === "Sample Builder C")?.sponsored).toBe(
      true,
    );
  });

  it("draws Chennai's coast, sea, river and roads, and Madurai's river with no sea", () => {
    expect(plan.lines.map((line) => line.kind)).toEqual(
      expect.arrayContaining(["coast", "river", "road"]),
    );
    expect(plan.sea).not.toBeNull();
    const madurai = planCity([], "madurai");
    expect(madurai.sea).toBeNull();
    expect(madurai.lines.filter((line) => line.kind === "road").length).toBeGreaterThanOrEqual(3);
  });

  it("keeps ground trees off the sites and the roads", () => {
    expect(plan.trees.length).toBeGreaterThan(0);
    for (const tree of plan.trees) {
      for (const site of plan.sites) {
        expect(Math.hypot(site.east - tree.east, site.south - tree.south)).toBeGreaterThan(
          site.plan.radius,
        );
      }
    }
  });

  it("is the same plan whatever order the projects come in", () => {
    const reversed = planCity([...SAMPLE_PROJECTS].reverse(), "chennai");
    expect(reversed.sites.map((site) => [site.project.id, site.east, site.south]).sort()).toEqual(
      plan.sites.map((site) => [site.project.id, site.east, site.south]).sort(),
    );
  });

  it("draws a plain ground for a city it cannot draw, and knows city names", () => {
    expect(planCity(SAMPLE_PROJECTS, null).lines).toEqual([]);
    expect(cityKeyOf(" Chennai ")).toBe("chennai");
    expect(cityKeyOf("Coimbatore")).toBeNull();
  });

  it("adds points between the typed ones and measures distance to a line", () => {
    expect(
      densify(
        [
          { latitude: 0, longitude: 0 },
          { latitude: 1, longitude: 1 },
        ],
        4,
      ),
    ).toHaveLength(5);
    expect(
      distanceToLine({ east: 0, south: 5 }, [
        { east: -10, south: 0 },
        { east: 10, south: 0 },
      ]),
    ).toBe(5);
  });
});
