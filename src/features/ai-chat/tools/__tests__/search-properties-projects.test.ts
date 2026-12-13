import { beforeEach, describe, expect, it, vi } from "vitest";
import { listingRow, projectListItem, READ_AT, TOOL_CONTEXT } from "./fixtures";

// UT-ai-tool-one-list (ADR-215): a home search lists the matching projects in the same ranked list, for a signed-in
// customer. The reads are stand-ins; the homes and projects are made up.

const getSearchResults = vi.fn();
const getProjects = vi.fn();
const getProjectsForGuest = vi.fn();
const getPromotionLists = vi.fn();
const getProjectExtras = vi.fn();

const NO_PROMOTIONS = {
  sponsoredBuilders: new Set<string>(),
  sponsoredProjects: new Set<string>(),
  spotlightBuilders: new Set<string>(),
  topBuilders: new Set<string>(),
};

vi.mock("../../ranking/reads.server", () => ({
  // ADR-216: no locality centre is known in these tests, so nothing is widened.
  getLocalityCentre: vi.fn(async () => null),
  getPromotionLists,
  getProjectExtras,
  getPrimeRules: vi.fn(async () => ({
    ratePerSqft: null,
    totalPrice: null,
    rentPerMonth: null,
    rentPerSqftMonth: null,
  })),
  getHomeExtras: vi.fn(async () => new Map()),
}));
vi.mock("@/server/logger", () => ({ logger: { error: vi.fn(), warn: vi.fn() } }));
vi.mock("@/features/projects", async () => {
  const { bhkSizes, priceOf } = await import("@/features/projects/view");
  const { OFFER_TYPES, PRICE_TYPES, PROJECT_STATUSES } =
    await import("@/features/projects/schemas");
  return {
    getProjects,
    getProjectsForGuest,
    bhkSizes,
    priceOf,
    OFFER_TYPES,
    PRICE_TYPES,
    PROJECT_STATUSES,
    PROJECT_LIST_LIMIT: 60,
  };
});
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
const { comparablePrice } = await import("../listing-projects");
const { createTurnMemory } = await import("../../state/memory");
const reads = await import("../../ranking/reads.server");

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

const kind = (projectType: string, propertyType: string) => ({
  amenities: [],
  createdAt: null,
  areaMinSqft: null,
  projectType,
  propertyType,
});

const PROJECTS = [
  projectListItem({
    slug: "kadal-sale",
    locality: "Velachery",
    offerType: null,
    price: 6_500_000,
    priceType: "basic",
    bhkOptions: [2, 3],
    builderId: "b-paid",
  }),
  projectListItem({
    slug: "kadal-rent",
    locality: "Velachery",
    offerType: "rent",
    price: 28_000,
    priceType: "rent_per_month",
    bhkOptions: [2],
    builderId: "b-other",
  }),
  projectListItem({
    slug: "office-park",
    locality: "Velachery",
    offerType: "sale",
    price: 9_000_000,
    priceType: "basic",
    bhkOptions: [],
    builderId: "b-other",
  }),
];

const EXTRAS = new Map([
  ["kadal-sale", kind("residential", "apartment")],
  ["kadal-rent", kind("residential", "apartment")],
  ["office-park", kind("commercial", "office")],
]);

const search = (input: Record<string, unknown>, context = TOOL_CONTEXT) =>
  runTool([searchPropertiesTool], { name: "search_properties", input }, context);

beforeEach(() => {
  vi.clearAllMocks();
  getSearchResults.mockResolvedValue({
    status: "ok",
    homes: [
      listingRow({
        short_id: "home0001",
        listing_type: "sale",
        price: 6_000_000,
        locality: "Velachery",
      }),
    ],
    total: 1,
    readAt: READ_AT,
  });
  getProjects.mockResolvedValue({ status: "ok", projects: PROJECTS, readAt: READ_AT });
  getProjectsForGuest.mockResolvedValue({ status: "ok", projects: PROJECTS, readAt: READ_AT });
  getPromotionLists.mockResolvedValue(NO_PROMOTIONS);
  getProjectExtras.mockImplementation(
    async (slugs: string[]) => new Map([...EXTRAS].filter(([slug]) => slugs.includes(slug))),
  );
});

describe("UT-ai-tool-one-list: homes and projects in one list (ADR-215)", () => {
  it("lists the residential projects for sale with homes to buy, and counts them in the total", async () => {
    const result = await search({ ...NOTHING, listingType: "sale", locality: "Velachery" });
    expect(result.status).toBe("ok");
    if (result.status !== "ok") return;
    const output = result.output as {
      total: number;
      projects: { slug: string }[];
      order: string[];
    };
    expect(output.projects.map((project) => project.slug)).toEqual(["kadal-sale"]);
    expect(output.total).toBe(2);
    expect(output.order).toHaveLength(2);
    expect(output.order).toContain("project:kadal-sale");
    expect(output.order).toContain("home:home0001");
    expect(result.references.map((reference) => reference.kind).sort()).toEqual([
      "home",
      "project",
    ]);
  });

  it("lists projects for rent with homes to rent, by the monthly rent", async () => {
    const result = await search({ ...NOTHING, listingType: "rent", maxPrice: 30_000 });
    if (result.status !== "ok") throw new Error("the search failed");
    const output = result.output as { projects: { slug: string }[] };
    expect(output.projects.map((project) => project.slug)).toEqual(["kadal-rent"]);
  });

  it("reads commercial projects only for a commercial search", async () => {
    const homes = await search({ ...NOTHING, listingType: "sale" });
    const commercial = await search({
      ...NOTHING,
      listingType: "sale",
      propertyTypes: ["commercial"],
    });
    if (homes.status !== "ok" || commercial.status !== "ok") throw new Error("the search failed");
    expect(
      (homes.output as { projects: { slug: string }[] }).projects.map((project) => project.slug),
    ).not.toContain("office-park");
    expect(
      (commercial.output as { projects: { slug: string }[] }).projects.map(
        (project) => project.slug,
      ),
    ).toEqual(["office-park"]);
  });

  it("puts a promoted project first among the good matches", async () => {
    getPromotionLists.mockResolvedValue({
      ...NO_PROMOTIONS,
      sponsoredBuilders: new Set(["b-paid"]),
    });
    const result = await search({ ...NOTHING, listingType: "sale", locality: "Velachery" });
    if (result.status !== "ok") throw new Error("the search failed");
    expect((result.output as { order: string[] }).order[0]).toBe("project:kadal-sale");
  });

  it("lists the matching projects for a guest too, through the server-only reads (owner, 29 Nov 2026)", async () => {
    const result = await search(
      { ...NOTHING, listingType: "sale" },
      { ...TOOL_CONTEXT, signedIn: false },
    );
    if (result.status !== "ok") throw new Error("the search failed");
    expect(
      (result.output as { projects: { slug: string }[] }).projects.map((project) => project.slug),
    ).toEqual(["kadal-sale"]);
    expect(getProjects).not.toHaveBeenCalled();
    expect(getProjectsForGuest).toHaveBeenCalledTimes(1);
    expect(getProjectExtras).toHaveBeenCalledWith(expect.any(Array), true);
  });

  it("puts the projects into an order the customer asked for, by the same value as the homes (owner, 29 Nov 2026)", async () => {
    // The database gives the homes in the order asked for; the project at 65 L goes between the homes at 60 L and 70 L.
    const homes = [
      listingRow({ short_id: "home0001", listing_type: "sale", price: 6_000_000 }),
      listingRow({ short_id: "home0002", listing_type: "sale", price: 7_000_000 }),
    ];
    getSearchResults.mockResolvedValue({ status: "ok", homes, total: 2, readAt: READ_AT });
    const cheapest = await search({ ...NOTHING, listingType: "sale", sort: "price_asc" });
    if (cheapest.status !== "ok") throw new Error("the search failed");
    expect((cheapest.output as { order: string[] }).order).toEqual([
      "home:home0001",
      "project:kadal-sale",
      "home:home0002",
    ]);
    getSearchResults.mockResolvedValue({
      status: "ok",
      homes: [...homes].reverse(),
      total: 2,
      readAt: READ_AT,
    });
    const dearest = await search({ ...NOTHING, listingType: "sale", sort: "price_desc" });
    if (dearest.status !== "ok") throw new Error("the search failed");
    expect((dearest.output as { order: string[] }).order).toEqual([
      "home:home0002",
      "project:kadal-sale",
      "home:home0001",
    ]);
  });

  it("puts a project with several sizes after the homes for cheapest first with bedrooms asked for: its price may be a smaller home", async () => {
    // kadal-sale offers 2 and 3 BHK at 65 L, which is its cheapest unit, not its 3 BHK price.
    const homes = [
      listingRow({ short_id: "home0002", listing_type: "sale", price: 9_000_000, bhk: 3 }),
    ];
    getSearchResults.mockResolvedValue({ status: "ok", homes, total: 1, readAt: READ_AT });
    const result = await search({ ...NOTHING, listingType: "sale", bhk: 3, sort: "price_asc" });
    if (result.status !== "ok") throw new Error("the search failed");
    expect((result.output as { order: string[] }).order).toEqual([
      "home:home0002",
      "project:kadal-sale",
    ]);
  });

  it("puts a project with no known value after the homes, for largest first", async () => {
    const result = await search({ ...NOTHING, listingType: "sale", sort: "area_desc" });
    if (result.status !== "ok") throw new Error("the search failed");
    expect((result.output as { order: string[] }).order).toEqual([
      "home:home0001",
      "project:kadal-sale",
    ]);
  });

  it("lists only the projects that carry the label asked for: featured, Prime or budget", async () => {
    const slugs = async (label: string) => {
      const result = await search({ ...NOTHING, listingType: "sale", label });
      if (result.status !== "ok") throw new Error("the search failed");
      return (result.output as { projects: { slug: string }[] }).projects.map(
        (project) => project.slug,
      );
    };
    // Featured: a project featured in moderation, or one of a paid tier.
    expect(await slugs("featured")).toEqual(["kadal-sale"]);
    getProjects.mockResolvedValue({
      status: "ok",
      readAt: READ_AT,
      projects: PROJECTS.map((project) => ({ ...project, featured: false })),
    });
    expect(await slugs("featured")).toEqual([]);
    getPromotionLists.mockResolvedValue({
      ...NO_PROMOTIONS,
      sponsoredBuilders: new Set(["b-paid"]),
    });
    expect(await slugs("featured")).toEqual(["kadal-sale"]);
    // Prime: by the super admin's amounts; none set, none Prime.
    expect(await slugs("prime")).toEqual([]);
    vi.mocked(reads.getPrimeRules).mockResolvedValueOnce({
      ratePerSqft: null,
      totalPrice: 6_000_000,
      rentPerMonth: null,
      rentPerSqftMonth: null,
    });
    expect(await slugs("prime")).toEqual(["kadal-sale"]);
    // Budget: a total price up to 60 lakh, the same amount as a home's budget label.
    expect(await slugs("budget")).toEqual([]);
    getProjects.mockResolvedValue({
      status: "ok",
      readAt: READ_AT,
      projects: [
        projectListItem({
          slug: "budget-homes",
          locality: "Velachery",
          offerType: "sale",
          price: 5_500_000,
          priceType: "basic",
          bhkOptions: [2],
        }),
      ],
    });
    getProjectExtras.mockResolvedValue(
      new Map([["budget-homes", kind("residential", "apartment")]]),
    );
    expect(await slugs("budget")).toEqual(["budget-homes"]);
  });

  it("still answers with the homes when the projects cannot be read", async () => {
    getProjects.mockRejectedValue(new Error("down"));
    const result = await search({ ...NOTHING, listingType: "sale" });
    expect(result.status).toBe("ok");
    if (result.status !== "ok") return;
    expect((result.output as { projects: unknown[]; total: number }).projects).toEqual([]);
    expect((result.output as { total: number }).total).toBe(1);
  });

  it("pages through the one list without repeating a project, and remembers it as a project", async () => {
    const memory = createTurnMemory(null);
    const context = { ...TOOL_CONTEXT, search: memory };
    await search({ ...NOTHING, listingType: "sale", locality: "Velachery" }, context);
    expect(memory.next().seen).toContain("project:kadal-sale");
    expect(memory.next().seen).toContain("home:home0001");
    const next = await search(
      { ...NOTHING, listingType: "sale", locality: "Velachery", page: "next" },
      context,
    );
    if (next.status !== "ok") throw new Error("the search failed");
    expect((next.output as { order: string[] }).order).toEqual([]);
  });
});

/** A builder's project of one kind, priced as given, with the sizes the builder gave (ADR-246). */
const KIND_PROJECTS = [
  projectListItem({
    slug: "flat-sale",
    locality: "Velachery",
    price: 7_000_000,
    priceType: "basic",
  }),
  projectListItem({
    slug: "apartment-sale",
    locality: "Velachery",
    price: 6_800_000,
    priceType: "basic",
  }),
  projectListItem({
    slug: "layout",
    locality: "Velachery",
    price: 4_500,
    priceType: "per_sqft",
    bhkOptions: [],
  }),
  projectListItem({
    slug: "land",
    locality: "Velachery",
    offerType: "sale",
    price: 2_000,
    priceType: "per_sqft",
    bhkOptions: [],
  }),
  projectListItem({
    slug: "no-sizes",
    locality: "Velachery",
    price: 5_000,
    priceType: "per_sqft",
    bhkOptions: [],
  }),
  projectListItem({ slug: "villas", locality: "Velachery", price: 15_000_000, priceType: "basic" }),
  projectListItem({
    slug: "offices",
    locality: "Velachery",
    offerType: "sale",
    price: 9_000,
    priceType: "per_sqft",
    bhkOptions: [],
  }),
  projectListItem({
    slug: "cowork",
    locality: "Velachery",
    offerType: "rent",
    price: 90,
    priceType: "rent_per_sqft_month",
    bhkOptions: [],
  }),
];

const sized = (
  projectType: string,
  propertyType: string,
  areaMinSqft: number | null = null,
  areaMaxSqft: number | null = null,
) => ({ ...kind(projectType, propertyType), areaMinSqft, areaMaxSqft });

const KIND_EXTRAS = new Map([
  ["flat-sale", sized("commercial", "flat")],
  ["apartment-sale", sized("residential", "apartment")],
  ["layout", sized("residential", "plot", 1200, 2400)],
  ["land", sized("commercial", "vacant_land", 2400, 4800)],
  ["no-sizes", sized("residential", "plot")],
  ["villas", sized("residential", "villa")],
  ["offices", sized("commercial", "office", 800, 2000)],
  ["cowork", sized("commercial", "co_working", 300, 1000)],
]);

type KindOutput = {
  projects: { slug: string; estimatedTotalText: string | null }[];
  order: string[];
};

async function kindSearch(filters: Record<string, unknown>): Promise<KindOutput> {
  getProjects.mockResolvedValue({ status: "ok", projects: KIND_PROJECTS, readAt: READ_AT });
  getProjectExtras.mockImplementation(
    async (slugs: string[]) => new Map([...KIND_EXTRAS].filter(([slug]) => slugs.includes(slug))),
  );
  const result = await search({ ...NOTHING, locality: "Velachery", ...filters });
  if (result.status !== "ok") throw new Error("the search failed");
  return result.output as KindOutput;
}

const slugsOf = (output: KindOutput) => output.projects.map((project) => project.slug).sort();

describe("UT-ai-tool-one-list: every kind, as the builder typed it (ADR-246)", () => {
  it("finds a flat for an apartment search, whatever kind of project holds it", async () => {
    expect(
      slugsOf(await kindSearch({ listingType: "sale", propertyTypes: ["apartment"] })),
    ).toEqual(["apartment-sale", "flat-sale"]);
  });

  it("finds a plotted layout and vacant land for a plot search", async () => {
    expect(slugsOf(await kindSearch({ listingType: "sale", propertyTypes: ["plot"] }))).toEqual([
      "land",
      "layout",
      "no-sizes",
    ]);
  });

  it("finds offices and co-working spaces for a commercial search, for sale and for rent", async () => {
    expect(slugsOf(await kindSearch({ propertyTypes: ["commercial"] }))).toEqual([
      "cowork",
      "flat-sale",
      "land",
      "offices",
    ]);
    expect(
      slugsOf(await kindSearch({ listingType: "rent", propertyTypes: ["commercial"] })),
    ).toEqual(["cowork"]);
  });

  it("finds no project for a house, and the villa projects only when villas are searched too", async () => {
    expect(slugsOf(await kindSearch({ listingType: "sale", propertyTypes: ["house"] }))).toEqual(
      [],
    );
    expect(
      slugsOf(await kindSearch({ listingType: "sale", propertyTypes: ["house", "villa"] })),
    ).toEqual(["villas"]);
  });

  it("lists each project once when two kinds asked for both fit it", async () => {
    const output = await kindSearch({
      listingType: "sale",
      propertyTypes: ["apartment", "commercial"],
    });
    expect(output.order.filter((key) => key === "project:flat-sale")).toHaveLength(1);
  });
});

describe("UT-ai-tool-one-list: a project priced per sq ft meets a budget by its estimate (ADR-246)", () => {
  it("matches a maximum when its smallest size at the rate fits, and gives the estimated total", async () => {
    const output = await kindSearch({
      listingType: "sale",
      propertyTypes: ["plot"],
      maxPrice: 6_000_000,
    });
    expect(slugsOf(output)).toEqual(["land", "layout"]);
    expect(output.projects.find((project) => project.slug === "layout")?.estimatedTotalText).toBe(
      "about ₹54 L to ₹1.08 Cr for 1,200 sq.ft to 2,400 sq.ft",
    );
  });

  it("leaves it out when even its smallest size is over the maximum", async () => {
    expect(
      slugsOf(
        await kindSearch({ listingType: "sale", propertyTypes: ["plot"], maxPrice: 4_000_000 }),
      ),
    ).toEqual([]);
  });

  it("matches a minimum only when its largest size reaches it", async () => {
    expect(
      slugsOf(
        await kindSearch({ listingType: "sale", propertyTypes: ["plot"], minPrice: 10_000_000 }),
      ),
    ).toEqual(["layout"]);
    expect(
      slugsOf(
        await kindSearch({ listingType: "sale", propertyTypes: ["plot"], minPrice: 11_000_000 }),
      ),
    ).toEqual([]);
  });

  it("never matches a budget with no size given, as before, and still lists it without one", async () => {
    const withBudget = await kindSearch({
      listingType: "sale",
      propertyTypes: ["plot"],
      maxPrice: 900_000_000,
    });
    expect(slugsOf(withBudget)).not.toContain("no-sizes");
    const open = await kindSearch({ listingType: "sale", propertyTypes: ["plot"] });
    expect(
      open.projects.find((project) => project.slug === "no-sizes")?.estimatedTotalText,
    ).toBeNull();
  });

  it("works out a rent per sq ft per month against a monthly rent", async () => {
    const output = await kindSearch({
      listingType: "rent",
      propertyTypes: ["commercial"],
      maxPrice: 50_000,
    });
    expect(slugsOf(output)).toEqual(["cowork"]);
    expect(output.projects[0]?.estimatedTotalText).toBe(
      "about ₹27,000 to ₹90,000 a month for 300 sq.ft to 1,000 sq.ft",
    );
    expect(
      slugsOf(
        await kindSearch({ listingType: "rent", propertyTypes: ["commercial"], maxPrice: 20_000 }),
      ),
    ).toEqual([]);
  });

  it("puts it in a cheapest-first order by its smallest estimated total", async () => {
    getSearchResults.mockResolvedValue({ status: "ok", homes: [], total: 0, readAt: READ_AT });
    const output = await kindSearch({
      listingType: "sale",
      propertyTypes: ["plot"],
      sort: "price_asc",
    });
    expect(output.order).toEqual(["project:land", "project:layout", "project:no-sizes"]);
  });
});

describe("UT-ai-tool-one-list: the price a project compares by", () => {
  it("is the smallest estimated total of a rate, when the sizes are given (ADR-246)", () => {
    const layout = projectListItem({ price: 4_500, priceType: "per_sqft" });
    expect(comparablePrice(layout, { areaMinSqft: 1200, areaMaxSqft: 2400 })).toBe(5_400_000);
    expect(comparablePrice(layout, { areaMinSqft: null, areaMaxSqft: 2000 })).toBe(9_000_000);
  });

  it("is the monthly rent for rent, a total for sale, and none for a rate", () => {
    expect(comparablePrice(PROJECTS[1] ?? projectListItem())).toBe(28_000);
    expect(comparablePrice(PROJECTS[0] ?? projectListItem())).toBe(6_500_000);
    expect(comparablePrice(projectListItem({ price: 8_500, priceType: "per_sqft" }))).toBeNull();
    expect(
      comparablePrice(
        projectListItem({ offerType: "rent", price: 80, priceType: "rent_per_sqft_month" }),
      ),
    ).toBeNull();
  });
});

describe("UT-ai-tool-one-list: which promoted projects carry Featured in the chat", () => {
  it("is the paid lists and the moderation switch, not the Top developers page or none", async () => {
    const { carriesFeatured } = await import("../../ranking/promotions");
    expect(carriesFeatured("sponsored")).toBe(true);
    expect(carriesFeatured("featured")).toBe(true);
    expect(carriesFeatured("spotlight")).toBe(true);
    expect(carriesFeatured("top")).toBe(false);
    expect(carriesFeatured("none")).toBe(false);
  });
});
