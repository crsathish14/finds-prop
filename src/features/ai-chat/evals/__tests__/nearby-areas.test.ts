import { describe, expect, it, vi } from "vitest";

// UT-ai-eval-nearby-areas (ADR-216 amendment, 13 Dec 2026; AI first-time buyer plan step 2): the real home and project
// searches over the made-up eval world, for the owner's report. "Plots in Nungambakkam" finds none there; the result
// gives only the areas with plots within 15 km (Nanganallur and Pallikaranai, never Tambaram at about 20 km), nearest
// first with counts and distances, then the other kinds listed in Nungambakkam: the same for a guest and a signed-in
// customer, and for a search to rent. Every home and place is made up.

vi.mock(import("@/server/logger"), async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, logger: actual.createLogger({}, { level: "error", write: () => undefined }) };
});
vi.mock("@/features/search", async () => (await import("./world-modules")).searchModule());
vi.mock("@/features/projects", async () => (await import("./world-modules")).projectsModule());
vi.mock(import("../../ranking/reads.server"), async (importOriginal) =>
  (await import("./world-modules")).rankingReadsModule(await importOriginal()),
);
vi.mock("@/features/site", async () => (await import("./world-modules")).siteModule());

const { runTool } = await import("../../tools/run");
const { searchPropertiesTool } = await import("../../tools/search-properties");
const { searchProjectsTool } = await import("../../tools/search-projects");
const { TOOL_CONTEXT } = await import("../../tools/__tests__/fixtures");

const ASKED = {
  listingType: "sale",
  propertyTypes: ["plot"],
  bhk: null,
  minPrice: null,
  maxPrice: null,
  city: null,
  locality: "Nungambakkam",
  keyword: null,
  label: null,
  preferLocalities: null,
  preferAmenities: null,
  preferFurnishing: null,
  sort: null,
  page: null,
};

interface Facts {
  total: number;
  widened: { radiusKm: number } | null;
  nearbyAreas: { count: number; distanceKm: number; untrustedText: { name: string } }[];
  otherKinds: { propertyType: string; count: number }[];
}

async function search(input: Record<string, unknown>, signedIn: boolean): Promise<Facts> {
  const result = await runTool(
    [searchPropertiesTool],
    { name: "search_properties", input: { ...ASKED, ...input } },
    { ...TOOL_CONTEXT, signedIn },
  );
  if (result.status !== "ok") throw new Error(`the search failed: ${JSON.stringify(result)}`);
  return result.output as Facts;
}

const areas = (facts: Facts) =>
  facts.nearbyAreas.map((area) => [area.untrustedText.name, area.count, area.distanceKm]);

describe("UT-ai-eval-nearby-areas: plots in Nungambakkam, where none are listed", () => {
  it.each([
    ["a signed-in customer", true],
    ["a guest", false],
  ])(
    "gives %s the areas with plots within 15 km, then the other kinds there",
    async (_who, signedIn) => {
      const facts = await search({}, signedIn);
      expect(areas(facts)).toEqual([
        ["Nanganallur", 1, 10.4],
        // A home and the builder's plotted layout, counted together.
        ["Pallikaranai", 2, 13.9],
      ]);
      expect(facts.otherKinds).toEqual([{ propertyType: "apartment", count: 1 }]);
      expect(JSON.stringify(facts)).not.toMatch(/Tambaram|Guduvanchery/u);
    },
  );

  it("gives the rent areas within 15 km for a flat to rent, and the other kind to rent there", async () => {
    const facts = await search({ listingType: "rent", propertyTypes: ["apartment"] }, true);
    expect(facts.widened).toEqual({ radiusKm: 5 });
    expect(areas(facts)).toEqual([
      ["Anna Nagar", 1, 4.7],
      ["Adyar", 1, 5.5],
      ["Velachery", 1, 8.1],
    ]);
    expect(facts.otherKinds).toEqual([{ propertyType: "commercial", count: 1 }]);
  });

  it("keeps the budget: no nearby area has a plot under 50 lakh", async () => {
    const facts = await search({ maxPrice: 5_000_000 }, false);
    expect(facts.nearbyAreas).toEqual([]);
    expect(facts.otherKinds).toEqual([{ propertyType: "apartment", count: 1 }]);
  });

  it("gives the same areas for the builders' projects on search_projects", async () => {
    const result = await runTool(
      [searchProjectsTool],
      {
        name: "search_projects",
        input: {
          city: null,
          locality: "Nungambakkam",
          status: null,
          propertyTypes: ["plot"],
          bhk: null,
          maxPrice: null,
          prime: null,
          preferLocalities: null,
          preferAmenities: null,
          page: null,
        },
      },
      { ...TOOL_CONTEXT, signedIn: false },
    );
    if (result.status !== "ok") throw new Error("the project search failed");
    expect(areas(result.output as Facts)).toEqual([["Pallikaranai", 1, 13.9]]);
  });
});
