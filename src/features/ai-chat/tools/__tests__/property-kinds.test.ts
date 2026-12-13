import { describe, expect, it } from "vitest";
import { kindFits, kindsOf, projectIsKind, propertyTypesInput } from "../property-kinds";

// UT-ai-property-kinds (ADR-246): the words a builder may have chosen for the kind a customer searched. Code matches
// the words only; which kinds are close enough to search together is the model's choice (owner, 13 Dec 2026).

const project = (projectType: string | null, propertyType: string | null) => ({
  projectType,
  propertyType,
});

describe("UT-ai-property-kinds: the builder's words", () => {
  it.each([
    ["apartment", project("residential", "apartment"), true],
    ["apartment", project("commercial", "flat"), true],
    ["apartment", project("residential", "flat"), true],
    ["apartment", project("commercial", "office"), false],
    ["plot", project("residential", "plot"), true],
    ["plot", project("commercial", "vacant_land"), true],
    ["plot", project("residential", "villa"), false],
    ["villa", project("residential", "villa"), true],
    ["villa", project("commercial", "villa"), false],
    ["commercial", project("commercial", "flat"), true],
    ["commercial", project("commercial", "office"), true],
    ["commercial", project("residential", "office"), true],
    ["commercial", project("residential", "co_working"), true],
    ["commercial", project("residential", "apartment"), false],
    ["house", project("residential", "villa"), false],
    ["house", project("residential", "apartment"), false],
  ] as const)("a %s search and a project of %o: %s", (kind, extra, fits) => {
    expect(projectIsKind(extra, kind)).toBe(fits);
  });

  it("counts a project whose kind could not be read as residential with no property type", () => {
    expect(projectIsKind(undefined, "apartment")).toBe(false);
    expect(projectIsKind(undefined, "commercial")).toBe(false);
    expect(kindFits(undefined, null)).toBe(true);
  });

  it("lists residential projects only for a search with no kind, and any kind of a list", () => {
    expect(kindFits(project("residential", "plot"), null)).toBe(true);
    expect(kindFits(project("commercial", "office"), null)).toBe(false);
    expect(kindFits(project("residential", "villa"), ["house", "villa"])).toBe(true);
    expect(kindFits(project("residential", "villa"), ["house"])).toBe(false);
  });
});

describe("UT-ai-property-kinds: the list of kinds", () => {
  it("keeps each kind once, in the order given, and reads an empty list as any", () => {
    expect(kindsOf(["villa", "house", "villa"])).toEqual(["villa", "house"]);
    expect(kindsOf([])).toBeNull();
    expect(kindsOf(null)).toBeNull();
  });

  it("takes one to three kinds of the site's own, or null", () => {
    const input = propertyTypesInput("");
    expect(input.safeParse(null).success).toBe(true);
    expect(input.safeParse(["plot"]).success).toBe(true);
    expect(input.safeParse(["villa", "house", "plot"]).success).toBe(true);
    expect(input.safeParse([]).success).toBe(false);
    expect(input.safeParse(["villa", "house", "plot", "apartment"]).success).toBe(false);
    expect(input.safeParse(["bungalow"]).success).toBe(false);
  });
});
