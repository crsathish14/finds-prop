import { describe, expect, it, vi } from "vitest";

const flags = vi.hoisted(() => ({ explore3d: false }));
const notFound = vi.hoisted(() =>
  vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
);
vi.mock("next/navigation", () => ({ notFound }));
vi.mock("@/features/explore", () => ({ ExploreScreen: () => null }));
vi.mock("@/features/site", () => ({
  getTranslate: async () => (key: string) => key,
  getFeatureFlags: () => ({
    aiSearch: false,
    mapView: false,
    pgListings: false,
    buyerInterest: false,
    explore3d: flags.explore3d,
  }),
}));

const { default: ExplorePage, generateMetadata } = await import("../(public)/explore/page");

const searchParams = Promise.resolve({});

describe("UT-explore-page: /explore behind FLAG_EXPLORE_3D (ADR-235)", () => {
  it("does not exist while the flag is off", async () => {
    flags.explore3d = false;
    await expect(ExplorePage({ searchParams })).rejects.toThrow("NEXT_NOT_FOUND");
    expect(notFound).toHaveBeenCalled();
  });

  it("draws the scene while the flag is on", async () => {
    flags.explore3d = true;
    notFound.mockClear();
    await expect(ExplorePage({ searchParams })).resolves.toBeTruthy();
    expect(notFound).not.toHaveBeenCalled();
  });

  it("is kept out of search engines", async () => {
    const metadata = await generateMetadata();
    expect(metadata.title).toBe("explore3d.pageTitle");
    expect(metadata.robots).toEqual({ index: false, follow: false });
  });
});
