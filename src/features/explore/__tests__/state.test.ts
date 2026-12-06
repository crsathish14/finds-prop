import { describe, expect, it } from "vitest";
import { SAMPLE_PROJECTS } from "../sample";
import {
  backOf,
  headerCityStep,
  hrefOf,
  levelOf,
  nextStep,
  parseLook,
  parseStep,
  resolveStep,
  stepFromSearch,
  type ExploreStep,
} from "../state";

const city: ExploreStep = {
  city: "chennai",
  pick: null,
  builder: null,
  project: null,
  floors: false,
};
const first = SAMPLE_PROJECTS[0];
const builderA = first?.builderId ?? "";
const builderB = SAMPLE_PROJECTS.find((project) => project.builderId !== builderA)?.builderId ?? "";
const ownProjects = SAMPLE_PROJECTS.filter((project) => project.builderId === builderA);
const towers = () => true;
const fromAddress = (query: string) => parseStep((name) => new URLSearchParams(query).get(name));

describe("UT-explore-state: the step in the address (ADR-235)", () => {
  it("reads every part and drops values in the wrong shape", () => {
    const step = fromAddress(
      `city=Chennai&b=${builderA.toUpperCase()}&p=sample-sea-breeze&floors=1`,
    );
    expect(step).toEqual({
      city: "chennai",
      pick: null,
      builder: builderA,
      project: "sample-sea-breeze",
      floors: true,
    });
    expect(fromAddress("city=%3Cx%3E&b=not-an-id&p=Bad+Slug!&floors=yes")).toEqual({
      city: null,
      pick: null,
      builder: null,
      project: null,
      floors: false,
    });
  });

  it("needs a project for floors, and a builder's world clears the pick", () => {
    expect(stepFromSearch({ floors: "1" })).toMatchObject({ floors: false });
    expect(fromAddress(`pick=${builderA}&b=${builderB}`)).toMatchObject({
      pick: null,
      builder: builderB,
    });
  });

  it("drops builders and projects that are not on hand, and finds a project's builder", () => {
    expect(
      resolveStep({ ...city, builder: "00000000-0000-4000-b000-000000000999" }, SAMPLE_PROJECTS),
    ).toEqual(city);
    expect(resolveStep({ ...city, project: "sample-sea-breeze" }, SAMPLE_PROJECTS)).toMatchObject({
      builder: builderA,
      project: "sample-sea-breeze",
    });
  });

  it("goes back one step at a time: floors, project, builder, the pick, the city", () => {
    const floors: ExploreStep = {
      ...city,
      builder: builderA,
      project: "sample-sea-breeze",
      floors: true,
    };
    const levels = [];
    let step = floors;
    for (let index = 0; index < 5; index += 1) {
      levels.push(levelOf(step));
      step = backOf(step);
    }
    expect(levels).toEqual(["floors", "project", "builder", "picked", "city"]);
    expect(backOf(city)).toEqual(city);
  });

  it("writes each step as an address and leaves empty parts out", () => {
    expect(hrefOf(city)).toBe("/explore?city=chennai");
    expect(hrefOf({ ...city, city: null })).toBe("/explore");
    expect(hrefOf({ ...city, pick: builderA })).toBe(`/explore?city=chennai&pick=${builderA}`);
    expect(hrefOf({ ...city, builder: builderA, project: "sample-sea-breeze", floors: true })).toBe(
      `/explore?city=chennai&b=${builderA}&p=sample-sea-breeze&floors=1`,
    );
  });
});

describe("UT-explore-taps: what a tap leads to (ADR-235, plan section 1)", () => {
  const site = (projectId: string, builderId: string, tower = false) =>
    ({ kind: "site", projectId, builderId, tower }) as const;

  it("picks the builder, then flies into their world, then into a project, then opens its floors", () => {
    const picked = nextStep(city, site(first?.id ?? "", builderA), SAMPLE_PROJECTS, towers);
    expect(levelOf(picked)).toBe("picked");
    const world = nextStep(picked, site(first?.id ?? "", builderA), SAMPLE_PROJECTS, towers);
    expect(world).toMatchObject({ builder: builderA, pick: null });
    const project = nextStep(world, site(first?.id ?? "", builderA), SAMPLE_PROJECTS, towers);
    expect(project).toMatchObject({ project: first?.slug, floors: false });
    const floors = nextStep(
      project,
      site(first?.id ?? "", builderA, true),
      SAMPLE_PROJECTS,
      towers,
    );
    expect(levelOf(floors)).toBe("floors");
  });

  it("a tap on the project but not its tower, or on a project without towers, opens nothing", () => {
    const project: ExploreStep = { ...city, builder: builderA, project: first?.slug ?? null };
    expect(nextStep(project, site(first?.id ?? "", builderA), SAMPLE_PROJECTS, towers)).toEqual(
      project,
    );
    expect(
      nextStep(project, site(first?.id ?? "", builderA, true), SAMPLE_PROJECTS, () => false),
    ).toEqual(project);
  });

  it("moves to another project of the same builder", () => {
    const other = ownProjects[1];
    const project: ExploreStep = { ...city, builder: builderA, project: first?.slug ?? null };
    expect(
      nextStep(project, site(other?.id ?? "", builderA), SAMPLE_PROJECTS, towers),
    ).toMatchObject({
      project: other?.slug,
    });
  });

  it("a building of another builder picks that builder in the city", () => {
    const otherProject = SAMPLE_PROJECTS.find((project) => project.builderId === builderB);
    const world: ExploreStep = { ...city, builder: builderA };
    expect(
      nextStep(world, site(otherProject?.id ?? "", builderB), SAMPLE_PROJECTS, towers),
    ).toEqual({
      ...city,
      pick: builderB,
    });
  });

  it("empty ground goes back one step", () => {
    const world: ExploreStep = { ...city, builder: builderA };
    expect(nextStep(world, { kind: "ground" }, SAMPLE_PROJECTS, towers)).toEqual({
      ...city,
      pick: builderA,
    });
  });
});

describe("UT-explore-look: the evening flag in the address (plan step 7, owner 5 Dec 2026)", () => {
  const lookOf = (query: string) => parseLook((name) => new URLSearchParams(query).get(name));

  it("reads evening=1 and nothing else as the evening", () => {
    expect(lookOf("city=chennai&evening=1")).toEqual({ evening: true });
    expect(lookOf("city=chennai")).toEqual({});
    expect(lookOf("evening=0")).toEqual({});
    expect(lookOf("evening=yes")).toEqual({});
  });

  it("keeps the flag in every address it is given to, and leaves it out otherwise", () => {
    expect(hrefOf(city, { evening: true })).toBe("/explore?city=chennai&evening=1");
    expect(hrefOf(city, {})).toBe("/explore?city=chennai");
    expect(hrefOf(city)).toBe("/explore?city=chennai");
    const deep = fromAddress("city=chennai&b=" + builderA + "&evening=1");
    expect(hrefOf(deep, lookOf("evening=1"))).toContain("evening=1");
    expect(hrefOf(deep)).not.toContain("evening");
  });
});

describe("UT-explore-header-city: the header's city moves the world (owner 5 Dec 2026)", () => {
  it("goes to the top of a new header city, with everything else cleared", () => {
    expect(headerCityStep("chennai", "madurai", "chennai")).toEqual({
      city: "madurai",
      pick: null,
      builder: null,
      project: null,
      floors: false,
    });
  });

  it("does nothing when the header's city did not change (the first load, where the address wins)", () => {
    expect(headerCityStep("chennai", "chennai", "madurai")).toBeNull();
  });

  it("does nothing when the new header city is already on screen", () => {
    expect(headerCityStep("chennai", "madurai", "madurai")).toBeNull();
  });

  it("goes to a city without a hand-drawn ground too, and ignores a key the address could not hold", () => {
    expect(headerCityStep("chennai", "coimbatore", "chennai")?.city).toBe("coimbatore");
    expect(headerCityStep("chennai", "Navi Mumbai", "chennai")).toBeNull();
  });
});
