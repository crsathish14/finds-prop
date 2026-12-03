import { beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.fn();
const warn = vi.fn();
const error = vi.fn();

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheTag: vi.fn(), cacheLife: vi.fn() }));
vi.mock("@/server/supabase/public", () => ({ createPublicSupabase: () => ({ rpc }) }));
vi.mock("@/server/logger", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  logger: { warn, error },
}));

const { BUILDER_LISTINGS_MAX, getBuilder, getBuilderListings } = await import("../queries");

const BUILDER = "00000000-0000-4000-b000-0000000000f1";

const builderRow = (overrides: Record<string, unknown> = {}) => ({
  id: BUILDER,
  name: "Sunrise Builders",
  tagline: "Homes built to last",
  description: null,
  logo_path: null,
  logo_url: null,
  website: "https://sunrise.example.test",
  established_year: 2005,
  projects_delivered: 12,
  listing_count: 4,
  localities: ["Adyar", "Velachery"],
  ...overrides,
});

const home = (shortId: string) => ({
  short_id: shortId,
  slug: "3-bhk-apartment-adyar",
  listing_type: "sale",
  property_type: "apartment",
  title: "3 BHK apartment",
  bhk: 3,
  bathrooms: 2,
  area_sqft: 1420,
  price: 12_500_000,
  locality: "Adyar",
  city: "Chennai",
  label: null,
  published_at: "2026-11-01T06:00:00Z",
  cover_path: null,
  cover_alt: null,
});

const project = (slug: string) => ({
  slug,
  name: "Sunrise One",
  project_status: "new_launch",
  offer_type: null,
  price: 9500,
  price_type: "per_sqft",
  bhk_options: [2, 3],
  locality: "Adyar",
  images: [],
  featured: false,
  builders: { id: BUILDER, name: "Sunrise Builders" },
});

beforeEach(() => vi.clearAllMocks());

describe("getBuilder", () => {
  it("asks for one builder and gives the page facts with the years in business", async () => {
    rpc.mockResolvedValue({ data: [builderRow()], error: null });
    const builder = await getBuilder(BUILDER);
    expect(rpc).toHaveBeenCalledWith("public_builders", { p_id: BUILDER });
    expect(builder).toMatchObject({
      name: "Sunrise Builders",
      website: "https://sunrise.example.test",
      projects_delivered: 12,
      listing_count: 4,
      localities: ["Adyar", "Velachery"],
    });
    expect(builder?.years).toEqual(expect.any(Number));
  });

  it("gives nothing for an id that is no active builder", async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    await expect(getBuilder(BUILDER)).resolves.toBeNull();
    expect(warn).not.toHaveBeenCalled();
  });

  it("gives nothing, and logs only the code, when the read fails", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "XX000", message: "secret detail" } });
    await expect(getBuilder(BUILDER)).resolves.toBeNull();
    expect(error).toHaveBeenCalledWith(expect.any(String), { errorCode: "XX000" });
  });

  it("skips a row that does not fit and says so", async () => {
    rpc.mockResolvedValue({ data: [{ nonsense: true }], error: null });
    await expect(getBuilder(BUILDER)).resolves.toBeNull();
    expect(warn).toHaveBeenCalled();
  });
});

describe("getBuilderListings", () => {
  it("asks for the builder's listings and gives homes and projects the cards can take", async () => {
    rpc.mockResolvedValue({
      data: { homes: [home("k3x9a2bd")], projects: [project("sunrise-one")] },
      error: null,
    });
    const listings = await getBuilderListings(BUILDER);
    expect(rpc).toHaveBeenCalledWith("builder_listings", { p_id: BUILDER });
    expect(listings.homes).toHaveLength(1);
    expect(listings.homes[0]?.ageDays).toEqual(expect.any(Number));
    expect(listings.projects[0]).toMatchObject({
      slug: "sunrise-one",
      developerName: "Sunrise Builders",
    });
  });

  it("shows at most six of each and skips a row that does not fit", async () => {
    const homes = Array.from({ length: 8 }, (_, index) => home(`k3x9a2b${index}`));
    rpc.mockResolvedValue({
      data: {
        homes: [...homes, { nonsense: true }],
        projects: Array.from({ length: 8 }, (_, index) => project(`p-${index}`)),
      },
      error: null,
    });
    const listings = await getBuilderListings(BUILDER);
    expect(listings.homes).toHaveLength(BUILDER_LISTINGS_MAX);
    expect(listings.projects).toHaveLength(BUILDER_LISTINGS_MAX);
    expect(warn).toHaveBeenCalled();
  });

  it("gives no listings, and logs only the code, when the read fails", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "XX000", message: "secret detail" } });
    await expect(getBuilderListings(BUILDER)).resolves.toEqual({ homes: [], projects: [] });
    expect(error).toHaveBeenCalledWith(expect.any(String), { errorCode: "XX000" });
  });
});
