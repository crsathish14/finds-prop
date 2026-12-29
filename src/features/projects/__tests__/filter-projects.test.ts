import { describe, expect, it } from "vitest";
import { CITY_ZONES } from "@/config/zones";
import {
  filterProjects,
  projectBuilderOptions,
  projectFiltersNeedKinds,
  withKnownBuilders,
  type FilterContext,
} from "../filter-projects";
import {
  PROJECT_SEARCH_ADDRESS_NAME,
  parseProjectFilters,
  projectFiltersToQuery,
  type ProjectFilters,
} from "../filter-schemas";
const RADIUS = "r";
import type { ProjectKind } from "../queries";
import type { ProjectListItem } from "../types";

function project(slug: string, extra: Partial<ProjectListItem> = {}): ProjectListItem {
  return {
    slug,
    name: `Project ${slug}`,
    developerName: "Acme Builders",
    builderId: "acme",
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
  latitude: null,
  longitude: null,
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

  it("matches the project name only, in any case: the builder has its own filter", () => {
    expect(
      slugs(filterProjects(list, filters({ [PROJECT_SEARCH_ADDRESS_NAME]: "GREEN" }), context())),
    ).toEqual(["a"]);
  });

  it("ignores spacing and punctuation", () => {
    expect(
      slugs(
        filterProjects(list, filters({ [PROJECT_SEARCH_ADDRESS_NAME]: "lake  view." }), context()),
      ),
    ).toEqual(["b"]);
  });

  it("finds nothing for a name nobody has", () => {
    expect(
      filterProjects(list, filters({ [PROJECT_SEARCH_ADDRESS_NAME]: "zzz" }), context()),
    ).toEqual([]);
  });
});

describe("place", () => {
  const list = [
    project("velachery", { locality: "Velachery" }),
    project("adyar", { locality: "Adyar" }),
    project("annanagar", { locality: "Anna Nagar" }),
    project("annaeast", { locality: "Anna Nagar East" }),
  ];

  it("matches a locality by its name, however it is spelt, including the areas named after it", () => {
    expect(slugs(filterProjects(list, filters({ locality: "anna  nagar" }), context()))).toEqual([
      "annanagar",
      "annaeast",
    ]);
  });

  it("matches every area of a zone when a zone is named", () => {
    const south = slugs(filterProjects(list, filters({ locality: "South Chennai" }), context()));
    expect(south).toEqual(["velachery", "adyar"]);
  });

  it("still reads an old area= link, as a locality with no point", () => {
    expect(slugs(filterProjects(list, filters({ area: "South Chennai" }), context()))).toEqual([
      "velachery",
      "adyar",
    ]);
    expect(filters({ area: "Adyar" })).toEqual({ sort: "featured", locality: "Adyar" });
  });

  describe("a place picked from the search, with its point", () => {
    const VELACHERY = { lat: 12.9791, lng: 80.2212 };
    const near = project("near", { locality: "Guindy" });
    const far = project("far", { locality: "Porur" });
    const unplaced = project("unplaced", { locality: "Madipakkam" });
    const same = project("same", { locality: "Velachery" });
    const pointList = [near, far, unplaced, same];
    const extras = context({
      near: kind({ latitude: 13.0067, longitude: 80.2206 }),
      far: kind({ latitude: 13.0382, longitude: 80.1565 }),
      same: kind({ latitude: null, longitude: null }),
    });
    const place = (extra: Record<string, string> = {}) =>
      filters({
        locality: "Velachery",
        lat: String(VELACHERY.lat),
        lng: String(VELACHERY.lng),
        ...extra,
      });

    it("keeps a project within the distance and one in the place by name, and leaves the rest", () => {
      expect(slugs(filterProjects(pointList, place(), extras))).toEqual(["near", "same"]);
    });

    it("widens with the distance: 15 km reaches the far one, 2 km does not reach the near one", () => {
      expect(slugs(filterProjects(pointList, place({ [RADIUS]: "15" }), extras))).toEqual([
        "near",
        "far",
        "same",
      ]);
      expect(slugs(filterProjects(pointList, place({ [RADIUS]: "2" }), extras))).toEqual(["same"]);
    });

    it("matches a project with no point by its locality name alone", () => {
      const result = filterProjects(pointList, place({ [RADIUS]: "15" }), extras);
      expect(slugs(result)).not.toContain("unplaced");
      expect(slugs(result)).toContain("same");
    });

    it("needs the points of the projects, so the page reads them", () => {
      expect(projectFiltersNeedKinds(place())).toBe(true);
      expect(projectFiltersNeedKinds(filters({ locality: "Velachery" }))).toBe(false);
    });
  });
});

describe("builders", () => {
  const orphan = project("e");
  delete orphan.builderId;
  const list = [
    project("a", { builderId: "kadal", developerName: "Kadal Homes" }),
    project("b", { builderId: "nila", developerName: "Nila Habitats" }),
    project("c", { builderId: "kadal", developerName: "Kadal Homes" }),
    project("d", { builderId: "olive", developerName: "Olive Builders" }),
    orphan,
  ];

  it("keeps the projects of any of the chosen builders", () => {
    expect(slugs(filterProjects(list, filters({ builders: "kadal,olive" }), context()))).toEqual([
      "a",
      "c",
      "d",
    ]);
  });

  it("lists only the builders that have projects, once each, in name order, with their counts", () => {
    expect(projectBuilderOptions(list)).toEqual([
      { id: "kadal", name: "Kadal Homes", count: 2 },
      { id: "nila", name: "Nila Habitats", count: 1 },
      { id: "olive", name: "Olive Builders", count: 1 },
    ]);
    expect(projectBuilderOptions([])).toEqual([]);
  });

  it("drops a builder the city has no projects for, so a link from another city filters nothing", () => {
    const options = projectBuilderOptions(list);
    expect(withKnownBuilders(filters({ builders: "kadal,ghost" }), options).builders).toEqual([
      "kadal",
    ]);
    expect(withKnownBuilders(filters({ builders: "ghost" }), options).builders).toBeUndefined();
    expect(withKnownBuilders(filters(), options)).toEqual({ sort: "featured" });
  });

  it("is kept in the address by id, each once, and bad ids are dropped", () => {
    expect(
      filters({ builders: "kadal, olive ,kadal,bad id!,,x".replace("x", "nila") }).builders,
    ).toEqual(["kadal", "olive", "nila"]);
    expect(filters({ builders: "!!,<>" }).builders).toBeUndefined();
    expect(projectFiltersToQuery({ sort: "featured", builders: ["kadal", "olive"] })).toBe(
      "builders=kadal%2Colive",
    );
  });

  it("takes no more than twelve builders", () => {
    const many = Array.from({ length: 20 }, (_unused, index) => `b${index}`).join(",");
    expect(filters({ builders: many }).builders).toHaveLength(12);
  });
});

describe("the address of a place", () => {
  it("is written as the resale page writes it, and read back the same", () => {
    const query = projectFiltersToQuery({
      sort: "featured",
      locality: "Velachery",
      point: { lat: 12.9791, lng: 80.2212 },
      radiusKm: 10,
    });
    expect(query).toBe("locality=Velachery&lat=12.9791&lng=80.2212&r=10");
    expect(parseProjectFilters(Object.fromEntries(new URLSearchParams(query)))).toEqual({
      sort: "featured",
      locality: "Velachery",
      point: { lat: 12.9791, lng: 80.2212 },
      radiusKm: 10,
    });
  });

  it("leaves the default distance out, and drops a point with no locality or one coordinate, and a distance with no point", () => {
    expect(
      projectFiltersToQuery({
        sort: "featured",
        locality: "Adyar",
        point: { lat: 13, lng: 80.2 },
        radiusKm: 5,
      }),
    ).toBe("locality=Adyar&lat=13&lng=80.2");
    expect(filters({ lat: "13", lng: "80.2" })).toEqual({ sort: "featured" });
    expect(filters({ locality: "Adyar", lat: "13" })).toEqual({
      sort: "featured",
      locality: "Adyar",
    });
    expect(filters({ locality: "Adyar", [RADIUS]: "10" })).toEqual({
      sort: "featured",
      locality: "Adyar",
    });
    expect(
      filters({ locality: "Adyar", lat: "13", lng: "80", [RADIUS]: "7" }).radiusKm,
    ).toBeUndefined();
    expect(filters({ locality: "Adyar", lat: "95", lng: "80" }).point).toBeUndefined();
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
        locality: "Adyar",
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
        locality: "  ",
        area: "  ",
        builders: "###",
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
        locality: "Adyar",
        type: "villa",
        bhk: "3",
        max: "10000000",
        status: "ready_to_move",
        sort: "price_desc",
      }),
    ).toEqual({
      keyword: "lake",
      locality: "Adyar",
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
          locality: "Adyar",
          builders: "kadal",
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
