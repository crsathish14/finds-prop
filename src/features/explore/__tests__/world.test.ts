import { describe, expect, it } from "vitest";
import { cityKeyOf } from "../plan/cities";
import { madeUpCity } from "../made-up";
import {
  bendCoast,
  clearOfSites,
  densify,
  distanceToLine,
  inOutline,
  LINE_WIDTH,
  planCity,
  SAND_WIDTH,
} from "../plan/world";
import { SAMPLE_CHENNAI, SAMPLE_PROJECTS } from "../sample";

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

  describe("the coast makes room for the sites (map fix, 5 Dec 2026)", () => {
    const cities = [
      ["the sample city", plan],
      ["a city laid out like dev's Chennai", planCity(SAMPLE_CHENNAI, "chennai")],
    ] as const;

    it.each(cities)("no site circle crosses the coast or stands in the sea in %s", (_, city) => {
      const coast = city.lines.find((line) => line.kind === "coast")?.points ?? [];
      const sea = city.sea ?? [];
      expect(coast.length).toBeGreaterThan(1);
      for (const site of city.sites) {
        const centre = { east: site.east, south: site.south };
        // Clear of the coast by the land half of the sand plus a little beach.
        expect(distanceToLine(centre, coast)).toBeGreaterThan(site.plan.radius + SAND_WIDTH / 2);
        expect(inOutline(centre, sea)).toBe(false);
        // Every point of the site's edge is on land too.
        for (let step = 0; step < 16; step += 1) {
          const angle = (step / 16) * Math.PI * 2;
          const edge = {
            east: site.east + Math.cos(angle) * site.plan.radius,
            south: site.south + Math.sin(angle) * site.plan.radius,
          };
          expect(inOutline(edge, sea)).toBe(false);
          expect(inOutline(edge, city.land ?? [])).toBe(true);
        }
      }
    });

    it.each(cities)("never puts a ground tree on the sea side in %s", (_, city) => {
      const coast = city.lines.find((line) => line.kind === "coast")?.points ?? [];
      const sea = city.sea ?? [];
      expect(city.trees.length).toBeGreaterThan(0);
      for (const tree of city.trees) {
        expect(inOutline(tree, sea)).toBe(false);
        // Also by the coast itself: west of it at the same south, or beyond its ends on the land side.
        const first = coast[0];
        const last = coast.at(-1);
        if (first && tree.south < first.south) expect(tree.east).toBeLessThan(first.east);
        if (last && tree.south > last.south) expect(tree.east).toBeLessThan(last.east);
      }
    });

    it.each(cities)("keeps roads and rivers from running through a site in %s", (_, city) => {
      const lines = city.lines.filter((line) => line.kind !== "coast");
      expect(lines.some((line) => line.kind === "road")).toBe(true);
      expect(lines.some((line) => line.kind === "river")).toBe(true);
      for (const line of lines) {
        expect(line.points.length).toBeGreaterThan(1);
        for (const site of city.sites) {
          expect(distanceToLine(site, line.points)).toBeGreaterThan(
            site.plan.radius + LINE_WIDTH[line.kind] / 2,
          );
        }
      }
    });

    it("splits a line round a site and drops pieces too short to draw", () => {
      const line = [
        { east: -100, south: 0 },
        { east: 100, south: 0 },
      ];
      const runs = clearOfSites(line, [{ east: 0, south: 0, radius: 20 }], 5);
      expect(runs).toHaveLength(2);
      expect(runs[0]?.at(-1)?.east).toBeLessThanOrEqual(-25);
      expect(runs[1]?.[0]?.east).toBeGreaterThanOrEqual(25);
      expect(clearOfSites(line, [{ east: 0, south: 0, radius: 200 }], 5)).toEqual([]);
    });

    it("cuts the sea out of the land: they share the coast and never overlap", () => {
      const madras = planCity(SAMPLE_CHENNAI, "chennai");
      const coast = madras.lines.find((line) => line.kind === "coast")?.points ?? [];
      expect(madras.sea?.slice(1, 1 + coast.length)).toEqual(coast);
      expect(madras.land?.slice(2, 2 + coast.length)).toEqual(coast);
      for (const point of [
        { east: 0, south: 0 },
        { east: -500, south: 300 },
      ]) {
        expect(inOutline(point, madras.land ?? [])).toBe(true);
        expect(inOutline(point, madras.sea ?? [])).toBe(false);
      }
    });

    it("leaves the drawn coast where no site is near, and a river mouth reaches the moved shore", () => {
      const drawnOnly = planCity([], "chennai").lines.find((line) => line.kind === "coast");
      const bent = bendCoast(drawnOnly?.points ?? [], [], 20);
      expect(bent.moved.every((moved) => moved === 0)).toBe(true);
      const madras = planCity(SAMPLE_CHENNAI, "chennai");
      const coast = madras.lines.find((line) => line.kind === "coast")?.points ?? [];
      const mouth = madras.lines.find((line) => line.kind === "river")?.points[0];
      expect(mouth).toBeDefined();
      if (mouth) expect(distanceToLine(mouth, coast)).toBeLessThan(SAND_WIDTH / 2);
    });

    it("bends a coast round a site in the water, beyond the coast's ends too", () => {
      const coast = [
        { east: 0, south: -100 },
        { east: 0, south: 100 },
      ];
      const site = { east: 10, south: 0, radius: 20 };
      const beyond = { east: 30, south: 200, radius: 15 };
      const bent = bendCoast(coast, [site, beyond], 10);
      for (const circle of [site, beyond]) {
        expect(distanceToLine(circle, bent.coast)).toBeGreaterThanOrEqual(circle.radius + 10);
      }
      expect(bent.coast.at(-1)?.south).toBeGreaterThan(beyond.south + beyond.radius);
      // Every point only moves east (seaward), and the line still runs north to south.
      bent.moved.forEach((moved) => expect(moved).toBeGreaterThanOrEqual(0));
      for (let index = 1; index < bent.coast.length; index += 1) {
        expect(bent.coast[index]?.south ?? 0).toBeGreaterThan(bent.coast[index - 1]?.south ?? 0);
      }
    });

    it("knows a point east of the coast beyond its ends is in the sea", () => {
      const sea = [
        { east: 0, south: -1000 },
        { east: 0, south: -50 },
        { east: 0, south: 50 },
        { east: 0, south: 1000 },
        { east: 1000, south: 1000 },
        { east: 1000, south: -1000 },
      ];
      expect(inOutline({ east: 20, south: 400 }, sea)).toBe(true);
      expect(inOutline({ east: 20, south: 0 }, sea)).toBe(true);
      expect(inOutline({ east: -20, south: 400 }, sea)).toBe(false);
    });

    it("leaves Madurai, which has no sea, with the whole ground plane and trees", () => {
      const madurai = planCity(madeUpCity("madurai"), "madurai");
      expect(madurai.sea).toBeNull();
      expect(madurai.land).toBeNull();
      expect(madurai.trees.length).toBeGreaterThan(0);
      expect(madurai.lines.some((line) => line.kind === "coast")).toBe(false);
    });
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
