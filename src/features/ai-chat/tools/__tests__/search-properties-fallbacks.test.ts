import { beforeEach, describe, expect, it, vi } from "vitest";
import { localityKey } from "../../localities";
import type { ProjectMatchFilters } from "../listing-projects";
import { listingRow, projectListItem, READ_AT, TOOL_CONTEXT } from "./fixtures";

// UT-ai-tool-fallbacks (ADR-216): when a home search finds nothing, the same call widens around the locality's centre
// (guests too since 13 Dec 2026, owner A14), or gives the nearest other bedroom count, or the price range of our homes
// there; and (ADR-216 amendment, AI first-time buyer plan step 2) the real nearby areas within 15 km and the other kinds
// in the area asked. The reads are stand-ins; the homes and projects are made up.

const getSearchResults = vi.fn();
const getLocalityCentre = vi.fn();
const projectStock = vi.fn();

vi.mock("../../ranking/reads.server", () => ({
  getLocalityCentre,
  getHomeExtras: vi.fn(async () => new Map()),
  getProjectExtras: vi.fn(),
  getPromotionLists: vi.fn(),
}));
vi.mock("@/server/logger", () => ({ logger: { error: vi.fn(), warn: vi.fn() } }));
vi.mock("../listing-projects", () => ({
  projectsForHomeSearch: vi.fn(async () => null),
  projectStock,
}));
vi.mock("../search-projects", () => ({ toProjectSummary: vi.fn() }));
vi.mock("@/features/search", async () => {
  const { DEFAULT_RADIUS_KM, DEFAULT_SORT, DEFAULT_VIEW } =
    await import("@/features/search/schemas");
  const { NEARBY_RADIUS_KM, nearbyHomesToShow, nearbySearchParams, wantsNearby } =
    await import("@/features/search/nearby");
  return {
    getSearchResults,
    DEFAULT_RADIUS_KM,
    DEFAULT_SORT,
    DEFAULT_VIEW,
    NEARBY_RADIUS_KM,
    nearbyHomesToShow,
    nearbySearchParams,
    wantsNearby,
  };
});

const { runTool } = await import("../run");
const { searchPropertiesTool } = await import("../search-properties");

const NOTHING = {
  listingType: null,
  propertyTypes: null,
  bhk: null,
  minPrice: null,
  maxPrice: null,
  city: null,
  locality: null,
  keyword: null,
  label: null,
  preferLocalities: null,
  preferAmenities: null,
  preferFurnishing: null,
  sort: null,
  page: null,
};

const found = (homes: ReturnType<typeof listingRow>[], total = homes.length) => ({
  status: "ok",
  homes,
  total,
  readAt: READ_AT,
});
const none = found([]);

type Params = Record<string, unknown>;

const search = (input: Record<string, unknown>, context = TOOL_CONTEXT) =>
  runTool([searchPropertiesTool], { name: "search_properties", input }, context);

async function output(input: Record<string, unknown>, context = TOOL_CONTEXT) {
  const result = await search(input, context);
  if (result.status !== "ok") throw new Error(`the search failed: ${JSON.stringify(result)}`);
  return result.output as {
    total: number;
    homes: { homeId: string }[];
    widened: { radiusKm: number } | null;
    alternative: { bhk: number; total: number; homes: { homeId: string }[] } | null;
    priceRange: { lowestText: string; highestText: string; homesThere: number } | null;
    nearbyAreas: {
      count: number;
      distanceKm: number;
      propertyTypes: string[];
      untrustedText: { name: string };
    }[];
    otherKinds: { propertyType: string; count: number }[];
  };
}

/** A stand-in stock of live projects: each with its area, position and kinds; it fits a search of one of its kinds. */
function stockOf(
  specs: {
    slug: string;
    locality: string;
    point: { lat: number; lng: number } | null;
    kinds: string[];
  }[],
) {
  const projects = specs.map((spec) =>
    projectListItem({ slug: spec.slug, locality: spec.locality }),
  );
  const spec = (slug: string) => specs.find((candidate) => candidate.slug === slug);
  return {
    projects,
    extraOf: () => undefined,
    pointOf: (project: { slug: string }) => spec(project.slug)?.point ?? null,
    kindsOf: (project: { slug: string }) => spec(project.slug)?.kinds ?? [],
    fits: (project: { slug: string; locality: string }, filters: ProjectMatchFilters) => {
      const kinds = spec(project.slug)?.kinds ?? [];
      const area = filters.locality === null ? "" : localityKey(filters.locality);
      return (
        (filters.propertyTypes === null ||
          filters.propertyTypes.some((kind) => kinds.includes(kind))) &&
        localityKey(project.locality).includes(area)
      );
    },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  getLocalityCentre.mockResolvedValue({ lat: 12.98, lng: 80.22 });
  getSearchResults.mockResolvedValue(none);
  projectStock.mockResolvedValue(null);
});

describe("UT-ai-tool-fallbacks: widening around the locality (ADR-216)", () => {
  it("tries 5, 10 and 15 km around the centre in one call and answers with the smallest circle that holds homes", async () => {
    getSearchResults.mockImplementation(async (params: Params) => {
      if (params["lat"] === undefined) return none;
      return params["radiusKm"] === 5
        ? none
        : found([listingRow({ short_id: `near${String(params["radiusKm"])}aa` })]);
    });
    const result = await output({ ...NOTHING, locality: "Velachery" });
    expect(result.widened).toEqual({ radiusKm: 10 });
    expect(result.homes.map((home) => home.homeId)).toEqual(["near10aa"]);
    expect(result.total).toBe(1);
    const circles = getSearchResults.mock.calls
      .map(([params]) => params as Params)
      .filter((params) => params["lat"] !== undefined);
    expect(circles.map((params) => params["radiusKm"]).sort()).toEqual([10, 15, 5]);
    // The locality text is replaced by the circle, and nothing paid looks the place up.
    for (const params of circles) {
      expect(params["locality"]).toBeUndefined();
      expect(params).toMatchObject({ lat: 12.98, lng: 80.22 });
    }
  });

  it("widens for a guest too (owner, A14), through the guest reads, the centre from the projects read for them", async () => {
    getSearchResults.mockImplementation(async (params: Params) =>
      params["lat"] === undefined
        ? none
        : found([listingRow({ short_id: "neargst1", distance_km: 2 })]),
    );
    projectStock.mockResolvedValue(
      stockOf([
        {
          slug: "velachery-one",
          locality: "Velachery",
          point: { lat: 12.9, lng: 80.2 },
          kinds: [],
        },
      ]),
    );
    const guest = { ...TOOL_CONTEXT, signedIn: false };
    const result = await output({ ...NOTHING, locality: "Velachery" }, guest);
    expect(result.widened).toEqual({ radiusKm: 5 });
    expect(result.homes.map((home) => home.homeId)).toEqual(["neargst1"]);
    expect(getLocalityCentre).toHaveBeenCalledWith("Velachery", expect.any(Function), [
      { lat: 12.9, lng: 80.2, locality: "Velachery" },
    ]);
    for (const [, options] of getSearchResults.mock.calls) {
      expect(options).toMatchObject({ guest: true });
    }
    expect(projectStock).toHaveBeenCalledWith(null, guest);
  });

  it("never widens without a locality or a centre", async () => {
    expect((await output({ ...NOTHING, listingType: "sale" })).widened).toBeNull();
    expect(getLocalityCentre).not.toHaveBeenCalled();
    getLocalityCentre.mockResolvedValue(null);
    expect((await output({ ...NOTHING, locality: "Nowhere" })).widened).toBeNull();
  });

  it("reads nothing more when the search found homes", async () => {
    getSearchResults.mockResolvedValue(found([listingRow()]));
    const result = await output({ ...NOTHING, locality: "Velachery", bhk: 3 });
    expect(result).toMatchObject({ widened: null, alternative: null, priceRange: null });
    expect(getLocalityCentre).not.toHaveBeenCalled();
    expect(getSearchResults).toHaveBeenCalledTimes(1);
  });
});

describe("UT-ai-tool-fallbacks: the nearest alternative and the price range (ADR-216)", () => {
  it("gives homes with one bedroom fewer when the count asked for has none, apart from the matches", async () => {
    getLocalityCentre.mockResolvedValue(null);
    getSearchResults.mockImplementation(async (params: Params) =>
      params["bhk"] === 2
        ? found([listingRow({ short_id: "twobhk01" }), listingRow({ short_id: "twobhk02" })])
        : none,
    );
    const result = await output({ ...NOTHING, locality: "Velachery", bhk: 3, maxPrice: 9_000_000 });
    expect(result.homes).toEqual([]);
    expect(result.total).toBe(0);
    expect(result.alternative).toMatchObject({ bhk: 2, total: 2 });
    expect(result.alternative?.homes.map((home) => home.homeId)).toEqual(["twobhk01", "twobhk02"]);
  });

  it("gives the lowest and highest price of our homes there, when at least five are there", async () => {
    getLocalityCentre.mockResolvedValue(null);
    getSearchResults.mockImplementation(async (params: Params) => {
      if (params["maxPrice"] !== undefined) return none;
      if (params["sort"] === "price_asc") return found([listingRow({ price: 9_500_000 })], 6);
      if (params["sort"] === "price_desc") return found([listingRow({ price: 25_000_000 })], 6);
      return none;
    });
    const result = await output({
      ...NOTHING,
      listingType: "sale",
      locality: "Adyar",
      maxPrice: 9_000_000,
    });
    expect(result.priceRange).toEqual({
      lowestText: "₹95 L",
      highestText: "₹2.5 Cr",
      homesThere: 6,
    });
  });

  it("gives no price range for fewer than five homes, or when sale and rent are mixed", async () => {
    getLocalityCentre.mockResolvedValue(null);
    getSearchResults.mockImplementation(async (params: Params) =>
      params["maxPrice"] === undefined ? found([listingRow({ price: 9_500_000 })], 4) : none,
    );
    expect(
      (await output({ ...NOTHING, listingType: "sale", maxPrice: 9_000_000 })).priceRange,
    ).toBeNull();
    getSearchResults.mockImplementation(async (params: Params) =>
      params["maxPrice"] === undefined ? found([listingRow({ price: 9_500_000 })], 9) : none,
    );
    expect((await output({ ...NOTHING, maxPrice: 9_000_000 })).priceRange).toBeNull();
  });

  it("still answers when a fallback read fails", async () => {
    getSearchResults.mockImplementation(async (params: Params) =>
      params["lat"] !== undefined || params["bhk"] === 2 ? Promise.reject(new Error("down")) : none,
    );
    const result = await output({ ...NOTHING, locality: "Velachery", bhk: 3 });
    expect(result).toMatchObject({ total: 0, widened: null, alternative: null });
  });
});

/** Nungambakkam's centre in these tests, and points about that far from it. */
const CENTRE = { lat: 13.0569, lng: 80.2425 };
const PLOTS_IN_NUNGAMBAKKAM = {
  ...NOTHING,
  listingType: "sale",
  propertyTypes: ["plot"],
  locality: "Nungambakkam",
};

describe("UT-ai-tool-nearby-areas: real areas nearby when nothing matched (ADR-216 amendment)", () => {
  /** The homes inside each circle (each read gives every home within its radius), and each area's own search. */
  function world(options: { inArea?: Record<string, number> } = {}) {
    const circle = [
      listingRow({
        short_id: "ashok001",
        property_type: "plot",
        locality: "Ashok Nagar",
        distance_km: 4.04,
      }),
      listingRow({
        short_id: "ashok002",
        property_type: "plot",
        locality: "ashok nagar",
        distance_km: 4.6,
      }),
      listingRow({
        short_id: "valas001",
        property_type: "plot",
        locality: "Valasaravakkam",
        distance_km: 7.84,
      }),
      listingRow({
        short_id: "porur001",
        property_type: "plot",
        locality: "Porur",
        distance_km: 9.5,
      }),
      listingRow({
        short_id: "guind001",
        property_type: "plot",
        locality: "Guindy",
        distance_km: 11,
      }),
    ];
    getLocalityCentre.mockResolvedValue(CENTRE);
    getSearchResults.mockImplementation(async (params: Params) => {
      if (params["lat"] !== undefined) {
        const radius = Number(params["radiusKm"]);
        return found(circle.filter((home) => (home.distance_km ?? 0) <= radius));
      }
      const area = typeof params["locality"] === "string" ? params["locality"] : "";
      const count = options.inArea?.[area];
      return count === undefined ? none : found([listingRow({ short_id: "there001" })], count);
    });
  }

  it("groups the three circles' homes and the projects within 15 km by area, nearest first, at most three", async () => {
    world();
    projectStock.mockResolvedValue(
      stockOf([
        {
          slug: "valas-layout",
          locality: "Valasaravakkam",
          point: { lat: 13.1, lng: 80.25 },
          kinds: ["plot"],
        },
        {
          slug: "far-layout",
          locality: "Tambaram",
          point: { lat: 12.9291, lng: 80.1141 },
          kinds: ["plot"],
        },
        {
          slug: "near-villas",
          locality: "Kilpauk",
          point: { lat: 13.08, lng: 80.242 },
          kinds: ["villa"],
        },
      ]),
    );
    const result = await output(PLOTS_IN_NUNGAMBAKKAM);
    expect(result.widened).toEqual({ radiusKm: 5 });
    expect(result.nearbyAreas).toEqual([
      { count: 2, distanceKm: 4, propertyTypes: ["plot"], untrustedText: { name: "Ashok Nagar" } },
      {
        count: 2,
        distanceKm: 4.9,
        propertyTypes: ["plot"],
        untrustedText: { name: "Valasaravakkam" },
      },
      { count: 1, distanceKm: 9.5, propertyTypes: ["plot"], untrustedText: { name: "Porur" } },
    ]);
    // Tambaram lies beyond 15 km and Kilpauk has villas only: neither is named.
    const names = result.nearbyAreas.map((area) => area.untrustedText.name);
    expect(names).not.toContain("Tambaram");
    expect(names).not.toContain("Kilpauk");
  });

  it("counts each area as a search of it finds, homes and projects, never fewer than the circles saw", async () => {
    world({ inArea: { "Ashok Nagar": 5, Porur: 0 } });
    projectStock.mockResolvedValue(
      stockOf([{ slug: "ashok-layout", locality: "Ashok Nagar", point: null, kinds: ["plot"] }]),
    );
    const result = await output(PLOTS_IN_NUNGAMBAKKAM);
    const counts = Object.fromEntries(
      result.nearbyAreas.map((area) => [area.untrustedText.name, area.count]),
    );
    // Ashok Nagar: 5 homes found by its own search and one project with no position.
    expect(counts).toEqual({ "Ashok Nagar": 6, Valasaravakkam: 1, Porur: 1 });
    const areaReads = getSearchResults.mock.calls
      .map(([params]) => params as Params)
      .filter((params) => params["lat"] === undefined && params["locality"] !== "Nungambakkam");
    for (const params of areaReads) {
      expect(params).toMatchObject({ listingType: "sale", propertyType: "plot" });
    }
  });

  it("keeps the budget and bedrooms of the search in every nearby read", async () => {
    world();
    await output({ ...PLOTS_IN_NUNGAMBAKKAM, maxPrice: 4_000_000 });
    const nearby = getSearchResults.mock.calls
      .map(([params]) => params as Params)
      .filter(
        (params) => params["locality"] !== "Nungambakkam" && params["propertyType"] === "plot",
      );
    expect(nearby.length).toBeGreaterThan(3);
    for (const params of nearby) expect(params).toMatchObject({ maxPrice: 4_000_000 });
  });

  it("gives no nearby areas for a zone, a keyword search or a locality with no centre", async () => {
    world();
    getLocalityCentre.mockResolvedValue(null);
    expect((await output(PLOTS_IN_NUNGAMBAKKAM)).nearbyAreas).toEqual([]);
    getLocalityCentre.mockResolvedValue(CENTRE);
    expect((await output({ ...PLOTS_IN_NUNGAMBAKKAM, keyword: "corner" })).nearbyAreas).toEqual([]);
    expect(
      (await output({ ...PLOTS_IN_NUNGAMBAKKAM, locality: "South Chennai" })).nearbyAreas,
    ).toEqual([]);
  });

  it("still answers, with the homes' areas only, when the project stock cannot be read", async () => {
    world();
    projectStock.mockRejectedValue(new Error("down"));
    const result = await output(PLOTS_IN_NUNGAMBAKKAM);
    expect(result.nearbyAreas.map((area) => area.untrustedText.name)).toEqual([
      "Ashok Nagar",
      "Valasaravakkam",
      "Porur",
    ]);
  });
});

describe("UT-ai-tool-other-kinds: other kinds in the area asked when nothing matched (ADR-216 amendment)", () => {
  it("counts each kind not asked, homes and projects, for the same buy or rent at any price", async () => {
    getLocalityCentre.mockResolvedValue(null);
    getSearchResults.mockImplementation(async (params: Params) => {
      if (params["locality"] !== "Nungambakkam" || params["maxPrice"] !== undefined) return none;
      if (params["propertyType"] === "apartment") return found([listingRow()], 4);
      if (params["propertyType"] === "house") return found([listingRow()], 1);
      return none;
    });
    projectStock.mockResolvedValue(
      stockOf([
        { slug: "nung-flats", locality: "Nungambakkam", point: null, kinds: ["apartment"] },
        { slug: "adyar-office", locality: "Adyar", point: null, kinds: ["commercial"] },
      ]),
    );
    const result = await output({ ...PLOTS_IN_NUNGAMBAKKAM, maxPrice: 4_000_000, bhk: 2 });
    expect(result.otherKinds).toEqual([
      { propertyType: "apartment", count: 5 },
      { propertyType: "house", count: 1 },
    ]);
    const kindReads = getSearchResults.mock.calls
      .map(([params]) => params as Params)
      .filter((params) => params["propertyType"] !== "plot");
    expect(kindReads.map((params) => params["propertyType"]).sort()).toEqual([
      "apartment",
      "commercial",
      "house",
      "villa",
    ]);
    for (const params of kindReads) {
      expect(params).toMatchObject({ listingType: "sale", locality: "Nungambakkam" });
      expect(params["maxPrice"]).toBeUndefined();
      expect(params["bhk"]).toBeUndefined();
    }
  });

  it("gives none when any kind was asked, and the same for a guest through the guest reads", async () => {
    getLocalityCentre.mockResolvedValue(null);
    getSearchResults.mockImplementation(async (params: Params) =>
      params["propertyType"] === "apartment" ? found([listingRow()], 2) : none,
    );
    expect((await output({ ...NOTHING, locality: "Nungambakkam" })).otherKinds).toEqual([]);
    getSearchResults.mockClear();
    const guest = { ...TOOL_CONTEXT, signedIn: false };
    expect((await output(PLOTS_IN_NUNGAMBAKKAM, guest)).otherKinds).toEqual([
      { propertyType: "apartment", count: 2 },
    ]);
    for (const [, options] of getSearchResults.mock.calls) {
      expect(options).toMatchObject({ guest: true });
    }
  });
});
