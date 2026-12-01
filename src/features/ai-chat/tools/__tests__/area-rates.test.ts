import { beforeEach, describe, expect, it, vi } from "vitest";
import { AS_OF_TEXT, listingRow, projectListItem, READ_AT, TOOL_CONTEXT } from "./fixtures";

// UT-ai-tool-area-rates (owner, 29 Nov 2026, AI upgrade piece D): what homes cost in an area, counted by code from the
// listings, never a figure from fewer than five of them. Every home and project here is made up.

const getSearchResults = vi.fn();
const getProjects = vi.fn();

vi.mock("@/features/search", async () => {
  const { DEFAULT_SORT, DEFAULT_VIEW } = await import("@/features/search/schemas");
  return { getSearchResults, DEFAULT_SORT, DEFAULT_VIEW };
});
vi.mock("@/features/projects", () => ({ getProjects }));

const { runTool } = await import("../run");
const { areaRatesTool, AREA_RATES_MIN_LISTINGS } = await import("../area-rates");

/** Homes for sale with these prices (rupees) and areas (sq ft), all 2 BHK unless given. */
function homes(list: readonly (readonly [price: number, area: number | null, bhk?: number])[]) {
  return list.map(([price, area, bhk], index) =>
    listingRow({
      short_id: `home${String(index).padStart(4, "0")}`,
      price,
      area_sqft: area,
      bhk: bhk ?? 2,
    }),
  );
}

function read(rows: ReturnType<typeof homes>) {
  getSearchResults.mockResolvedValue({
    status: "ok",
    homes: rows,
    total: rows.length,
    readAt: READ_AT,
  });
}

const run = (input: Record<string, unknown> = {}, context = TOOL_CONTEXT) =>
  runTool(
    [areaRatesTool],
    { name: "area_rates", input: { locality: "Velachery", city: null, ...input } },
    context,
  );

beforeEach(() => {
  getSearchResults.mockReset();
  getProjects.mockReset().mockResolvedValue({ status: "ok", projects: [], readAt: READ_AT });
});

describe("UT-ai-tool-area-rates: the figures", () => {
  it("gives the middle rate per sq ft, the usual range and the typical price by bedrooms, with how many back each", async () => {
    expect(AREA_RATES_MIN_LISTINGS).toBe(5);
    // Rates 5,000 to 9,000 a sq ft over five 1,000 sq ft homes; the 3 BHK homes are too few for a price.
    read(
      homes([
        [5_000_000, 1000],
        [6_000_000, 1000],
        [7_000_000, 1000],
        [8_000_000, 1000],
        [9_000_000, 1000, 3],
      ]),
    );
    const outcome = await run();
    expect(outcome.status).toBe("ok");
    const output = JSON.parse(outcome.content) as Record<string, unknown>;
    expect(output).toMatchObject({
      asOf: AS_OF_TEXT,
      homesCounted: 5,
      ratePerSqft: { text: "₹7,000 per sq.ft", basedOn: 5 },
      usualRange: { low: "₹6,000 per sq.ft", high: "₹8,000 per sq.ft" },
      typicalPrice: [],
      projectRatePerSqft: null,
      tooFew: false,
    });
    expect(getSearchResults).toHaveBeenCalledWith(
      expect.objectContaining({ listingType: "sale", locality: "Velachery" }),
      {},
    );
  });

  it("gives a typical price only for a bedroom count with five homes, and the projects' rate from five that give one", async () => {
    read(
      homes(
        Array.from({ length: 6 }, (_, index) => [6_000_000 + index * 100_000, null, 2] as const),
      ),
    );
    getProjects.mockResolvedValue({
      status: "ok",
      readAt: READ_AT,
      projects: [
        ...[6200, 6400, 6600, 6800, 7000].map((price, index) =>
          projectListItem({
            slug: `p-${index}`,
            locality: "Velachery Main Road",
            price,
            priceType: "per_sqft",
          }),
        ),
        projectListItem({
          slug: "basic",
          locality: "Velachery",
          price: 9_000_000,
          priceType: "basic",
        }),
        projectListItem({
          slug: "elsewhere",
          locality: "Adyar",
          price: 15_000,
          priceType: "per_sqft",
        }),
      ],
    });
    const output = JSON.parse((await run()).content) as Record<string, unknown>;
    expect(output).toMatchObject({
      homesCounted: 0,
      ratePerSqft: null,
      usualRange: null,
      typicalPrice: [{ bhk: 2, text: "₹62 L", basedOn: 6 }],
      projectRatePerSqft: { text: "₹6,600 per sq.ft", basedOn: 5 },
      tooFew: false,
    });
  });

  it("says too few when fewer than five listings back every figure", async () => {
    read(
      homes([
        [5_000_000, 1000],
        [6_000_000, 1000],
      ]),
    );
    const output = JSON.parse((await run()).content) as Record<string, unknown>;
    expect(output).toMatchObject({
      homesCounted: 2,
      ratePerSqft: null,
      typicalPrice: [],
      tooFew: true,
    });
  });

  it("names no home, project or lister: figures only", async () => {
    read(homes(Array.from({ length: 5 }, () => [6_000_000, 1000] as const)));
    const outcome = await run();
    expect(outcome.status === "ok" ? outcome.references : null).toEqual([]);
    expect(outcome.content).not.toMatch(/home000|Velachery|title/u);
  });
});

describe("UT-ai-tool-area-rates: who may ask", () => {
  it("asks a visitor who is not signed in to sign in, and reads nothing", async () => {
    const outcome = await run({}, { ...TOOL_CONTEXT, signedIn: false });
    expect(outcome.status).not.toBe("ok");
    expect(getSearchResults).not.toHaveBeenCalled();
  });

  it("refuses an empty area", async () => {
    const outcome = await run({ locality: "   " });
    expect(outcome.status).not.toBe("ok");
    expect(getSearchResults).not.toHaveBeenCalled();
  });
});

describe("UT-ai-tool-area-rates: when a figure is missing (owner, 29 Nov 2026)", () => {
  it("tells the assistant to show the homes listed there instead of stopping or asking", () => {
    const description = areaRatesTool.description.toLowerCase();
    expect(description).toContain("do not stop there or ask which area first");
    expect(description).toContain("show them with their own prices");
    expect(description).toContain("never as the area's rate");
  });
});
