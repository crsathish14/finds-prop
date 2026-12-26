import { describe, expect, it } from "vitest";
import { CITY_ZONES } from "@/config/zones";
import {
  filterProjects,
  projectAreaOptions,
  projectFiltersNeedKinds,
  type FilterContext,
} from "../filter-projects";
import {
  PROJECT_SEARCH_ADDRESS_NAME,
  parseProjectFilters,
  type ProjectFilters,
} from "../filter-schemas";
import type { ProjectKind } from "../queries";
import type { ProjectListItem } from "../types";

function project(slug: string, extra: Partial<ProjectListItem> = {}): ProjectListItem {
  return {
    slug,
    name: `Project ${slug}`,
    developerName: "Acme Builders",
    status: "under_construction",
    offerType: null,
    price: 80_00_000,
    priceType: "basic",
    bhkOptions: [2, 3],
    locality: "Velachery",
    coverPath: null,
    featured: false,
    ...extra,
  };
}

const kind = (extra: Partial<ProjectKind> = {}): ProjectKind => ({
  projectType: "residential",
  propertyType: "apartment",
  areaMinSqft: null,
  areaMaxSqft: null,
  createdAt: null,
  ...extra,
});

function context(extras: Record<string, ProjectKind> = {}): FilterContext {
  return { extras: new Map(Object.entries(extras)), zones: CITY_ZONES, cityKey: "chennai" };
}

const filters = (input: Record<string, string> = {}): ProjectFilters => parseProjectFilters(input);
const slugs = (list: readonly ProjectListItem[]) => list.map((item) => item.slug);

describe("filterProjects with no filter", () => {
  it("keeps every project in the list's own order", () => {
    const list = [project("c"), project("a"), project("b")];
    expect(slugs(filterProjects(list, filters(), context()))).toEqual(["c", "a", "b"]);
  });

  it("does not change the list it is given", () => {
    const list = [project("a", { price: 2 }), project("b", { price: 1 })];
    filterProjects(list, filters({ sort: "price_asc" }), context());
    expect(slugs(list)).toEqual(["a", "b"]);
  });
});

describe("name search", () => {
  const list = [
    project("a", { name: "Green Meadows", developerName: "Sun Homes" }),
    project("b", { name: "Lake View", developerName: "Green Roots" }),
    project("c", { name: "Hill Top", developerName: "Sun Homes" }),
  ];

  it("matches the project name or the builder name, in any case", () => {
    expect(
      slugs(filterProjects(list, filters({ [PROJECT_SEARCH_ADDRESS_NAME]: "GREEN" }), context())),
    ).toEqual(["a", "b"]);
  });

  it("ignores spacing and punctuation", () => {
    expect(
      slugs(
        filterProjects(list, filters({ [PROJECT_SEARCH_ADDRESS_NAME]: "sun  homes." }), context()),
      ),
    ).toEqual(["a", "c"]);
  });

  it("finds nothing for a name nobody has", () => {
    expect(
      filterProjects(list, filters({ [PROJECT_SEARCH_ADDRESS_NAME]: "zzz" }), context()),
    ).toEqual([]);
  });
});

describe("area", () => {
  const list = [
    project("velachery", { locality: "Velachery" }),
    project("adyar", { locality: "Adyar" }),
    project("annanagar", { locality: "Anna Nagar" }),
    project("annaeast", { locality: "Anna Nagar East" }),
  ];

  it("matches one area exactly, however it is spelt", () => {
    expect(slugs(filterProjects(list, filters({ area: "anna  nagar" }), context()))).toEqual([
      "annanagar",
    ]);
  });

  it("matches every area of a zone when a zone is named", () => {
    const south = slugs(filterProjects(list, filters({ area: "South Chennai" }), context()));
    expect(south).toEqual(["velachery", "adyar"]);
  });
});

describe("property type", () => {
  const list = [project("flat"), project("villa"), project("plot"), project("office")];
  const extras = context({
    flat: kind({ propertyType: "flat" }),
    villa: kind({ propertyType: "villa" }),
    plot: kind({ propertyType: "vacant_land" }),
    office: kind({ projectType: "commercial", propertyType: "office" }),
  });

  it("reads a flat as an apartment", () => {
    expect(slugs(filterProjects(list, filters({ type: "apartment" }), extras))).toEqual(["flat"]);
  });

  it("matches villas, plots (vacant land) and commercial (office)", () => {
    expect(slugs(filterProjects(list, filters({ type: "villa" }), extras))).toEqual(["villa"]);
    expect(slugs(filterProjects(list, filters({ type: "plot" }), extras))).toEqual(["plot"]);
    expect(slugs(filterProjects(list, filters({ type: "commercial" }), extras))).toEqual([
      "office",
    ]);
  });

  it("reads a project with no extras as residential with no property type", () => {
    expect(filterProjects([project("x")], filters({ type: "apartment" }), context())).toEqual([]);
  });
});

describe("BHK", () => {
  it("keeps the projects that offer the size and hides those with none given", () => {
    const list = [
      project("two", { bhkOptions: [2] }),
      project("three", { bhkOptions: [3, 2] }),
      project("none", { bhkOptions: [] }),
      project("zero", { bhkOptions: [0] }),
    ];
    expect(slugs(filterProjects(list, filters({ bhk: "2" }), context()))).toEqual(["two", "three"]);
    expect(slugs(filterProjects(list, filters({ bhk: "1" }), context()))).toEqual([]);
  });
});

describe("status", () => {
  it("keeps one status and hides a project with none", () => {
    const list = [
      project("new", { status: "new_launch" }),
      project("built", { status: "under_construction" }),
      project("blank", { status: null }),
    ];
    expect(slugs(filterProjects(list, filters({ status: "new_launch" }), context()))).toEqual([
      "new",
    ]);
  });
});

describe("maximum budget", () => {
  const list = [
    project("cheap", { price: 40_00_000, priceType: "all_inclusive" }),
    project("edge", { price: 1_00_00_000, priceType: "basic" }),
    project("dear", { price: 2_00_00_000, priceType: "basic" }),
    project("rent", { offerType: "rent", price: 30_000, priceType: "rent_per_month" }),
    project("noprice", { price: null, priceType: null }),
    project("rate", { price: 5_000, priceType: "per_sqft" }),
    project("ratesized", { price: 5_000, priceType: "per_sqft" }),
  ];
  const extras = context({
    ratesized: kind({ areaMinSqft: 1_000, areaMaxSqft: 1_500 }),
  });

  it("keeps projects whose lowest total is at or under the maximum", () => {
    const kept = slugs(filterProjects(list, filters({ max: "10000000" }), extras));
    expect(kept).toEqual(["cheap", "edge", "ratesized"]);
  });

  it("estimates a rate per sq ft from the smallest size and hides one with no size", () => {
    // 5,000 x 1,000 = 50 L fits 75 L; with the largest size it would be 75 L, still the smallest counts.
    expect(slugs(filterProjects(list, filters({ max: "7500000" }), extras))).toEqual([
      "cheap",
      "ratesized",
    ]);
  });

  it("hides projects for rent and with no price", () => {
    const kept = slugs(filterProjects(list, filters({ max: "30000000" }), extras));
    expect(kept).not.toContain("rent");
    expect(kept).not.toContain("noprice");
    expect(kept).not.toContain("rate");
  });

  it("shows rent and unpriced projects again with no budget", () => {
    expect(filterProjects(list, filters(), extras)).toHaveLength(list.length);
  });
});

describe("combinations", () => {
  const list = [
    project("a", { locality: "Adyar", bhkOptions: [3], status: "new_launch", name: "Sea Breeze" }),
    project("b", { locality: "Adyar", bhkOptions: [2], status: "new_launch", name: "Sea Pearl" }),
    project("c", { locality: "Velachery", bhkOptions: [3], status: "new_launch" }),
    project("d", { locality: "Adyar", bhkOptions: [3], status: "ready_to_move" }),
  ];

  it("needs every filter to hold", () => {
    const result = filterProjects(
      list,
      filters({
        [PROJECT_SEARCH_ADDRESS_NAME]: "sea",
        area: "Adyar",
        bhk: "3",
        status: "new_launch",
      }),
      context(),
    );
    expect(slugs(result)).toEqual(["a"]);
  });

  it("filters first and sorts what is left", () => {
    const priced = [
      project("x", { price: 90_00_000 }),
      project("y", { price: 60_00_000 }),
      project("z", { price: 70_00_000, bhkOptions: [1] }),
    ];
    expect(
      slugs(filterProjects(priced, filters({ bhk: "2", sort: "price_asc" }), context())),
    ).toEqual(["y", "x"]);
  });
});

describe("sort", () => {
  it("puts the newest first and a project with no date last", () => {
    const list = [project("old"), project("none"), project("new")];
    const extras = context({
      old: kind({ createdAt: "2026-01-01T00:00:00Z" }),
      new: kind({ createdAt: "2026-12-01T00:00:00Z" }),
    });
    expect(slugs(filterProjects(list, filters({ sort: "newest" }), extras))).toEqual([
      "new",
      "old",
      "none",
    ]);
  });

  const mixed = [
    project("rent", { offerType: "rent", price: 25_000, priceType: "rent_per_month" }),
    project("none", { price: null, priceType: null }),
    project("high", { price: 2_00_00_000, priceType: "basic" }),
    project("estimate", { price: 6_000, priceType: "per_sqft" }),
    project("low", { price: 50_00_000, priceType: "all_inclusive" }),
    project("nosize", { price: 6_000, priceType: "per_sqft" }),
  ];
  const extras = context({ estimate: kind({ areaMinSqft: 1_000, areaMaxSqft: 1_200 }) });

  it("sorts sale by lowest price or estimate, then rent, then no price", () => {
    expect(slugs(filterProjects(mixed, filters({ sort: "price_asc" }), extras))).toEqual([
      "low",
      "estimate",
      "high",
      "rent",
      "none",
      "nosize",
    ]);
  });

  it("reverses the price order inside the groups but keeps sale, rent, none", () => {
    expect(slugs(filterProjects(mixed, filters({ sort: "price_desc" }), extras))).toEqual([
      "high",
      "estimate",
      "low",
      "rent",
      "none",
      "nosize",
    ]);
  });

  it("keeps the list's order for equal prices", () => {
    const equal = [project("first"), project("second"), project("third")];
    expect(slugs(filterProjects(equal, filters({ sort: "price_asc" }), context()))).toEqual([
      "first",
      "second",
      "third",
    ]);
  });
});

describe("bad values", () => {
  it("drops values that do not fit and leaves the rest", () => {
    expect(
      parseProjectFilters({
        [PROJECT_SEARCH_ADDRESS_NAME]: "x".repeat(81),
        area: "  ",
        type: "house",
        bhk: "5",
        max: "12345",
        status: "sold",
        sort: "cheapest",
      }),
    ).toEqual({ sort: "featured" });
  });

  it("reads valid values, trims text and takes the first of a repeated key", () => {
    expect(
      parseProjectFilters({
        [PROJECT_SEARCH_ADDRESS_NAME]: [" lake ", "other"],
        area: "Adyar",
        type: "villa",
        bhk: "3",
        max: "10000000",
        status: "ready_to_move",
        sort: "price_desc",
      }),
    ).toEqual({
      keyword: "lake",
      area: "Adyar",
      type: "villa",
      bhk: 3,
      max: 10_000_000,
      status: "ready_to_move",
      sort: "price_desc",
    });
  });

  it("returns every project when every value is bad", () => {
    const list = [project("a"), project("b")];
    const parsed = parseProjectFilters({ bhk: "9", status: "x", max: "-1", sort: "?" });
    expect(slugs(filterProjects(list, parsed, context()))).toEqual(["a", "b"]);
  });
});

describe("projectFiltersNeedKinds", () => {
  it("is false for the plain list and for filters the list itself can answer", () => {
    expect(projectFiltersNeedKinds(filters())).toBe(false);
    expect(
      projectFiltersNeedKinds(
        filters({
          [PROJECT_SEARCH_ADDRESS_NAME]: "x",
          area: "Adyar",
          bhk: "2",
          status: "new_launch",
        }),
      ),
    ).toBe(false);
  });

  it("is true for the kind, the budget and any sort but featured", () => {
    expect(projectFiltersNeedKinds(filters({ type: "villa" }))).toBe(true);
    expect(projectFiltersNeedKinds(filters({ max: "7500000" }))).toBe(true);
    expect(projectFiltersNeedKinds(filters({ sort: "newest" }))).toBe(true);
    expect(projectFiltersNeedKinds(filters({ sort: "price_desc" }))).toBe(true);
  });
});

describe("projectAreaOptions", () => {
  it("lists each area once, whatever its spelling, in name order", () => {
    const list = [
      project("a", { locality: "Porur" }),
      project("b", { locality: " porur " }),
      project("c", { locality: "Adyar" }),
    ];
    expect(projectAreaOptions(list, CITY_ZONES, "chennai").areas).toEqual(["Adyar", "Porur"]);
  });

  it("lists only the zones of the city that hold a project", () => {
    const south = projectAreaOptions(
      [project("a", { locality: "Velachery" })],
      CITY_ZONES,
      "chennai",
    );
    expect(south.zones).toContain("South Chennai");
    const none = projectAreaOptions(
      [project("a", { locality: "Mogappair" })],
      CITY_ZONES,
      "chennai",
    );
    expect(none.zones).not.toContain("South Chennai");
    expect(projectAreaOptions([project("a")], CITY_ZONES, "madurai").zones).toEqual([]);
  });

  it("gives nothing for an empty city, and skips a project with no locality", () => {
    expect(projectAreaOptions([], CITY_ZONES, "chennai")).toEqual({ areas: [], zones: [] });
    expect(
      projectAreaOptions([project("a", { locality: "" })], CITY_ZONES, "chennai").areas,
    ).toEqual([]);
  });
});
