import { beforeEach, describe, expect, it, vi } from "vitest";
import { CITY_ZONES } from "@/config/zones";
import { listingRow, READ_AT } from "./fixtures";
import type { Zone } from "../../zones";

// UT-ai-zone-search (ADR-224): a zone of a city read area by area through the results page's own search.

const getSearchResults = vi.fn();
vi.mock("server-only", () => ({}));
vi.mock("@/features/search", () => ({ getSearchResults }));

const { readHomes, zoneKeywords } = await import("../zone-search");

const south = CITY_ZONES.find((zone) => zone.name === "South Chennai") as Zone;
const BASE = { sort: "newest", show: 120, view: "grid" } as const;

const found = (homes: ReturnType<typeof listingRow>[], total = homes.length) => ({
  status: "ok" as const,
  homes,
  total,
  readAt: READ_AT,
});

beforeEach(() => {
  getSearchResults.mockReset();
});

describe("UT-ai-zone-search: the keywords", () => {
  it("joins the areas with or, quotes names of two words, and keeps each text within 120 characters", () => {
    const keywords = zoneKeywords(south);
    expect(keywords.length).toBeGreaterThan(1);
    for (const keyword of keywords) expect(keyword.length).toBeLessThanOrEqual(120);
    expect(keywords[0]?.startsWith('adyar or "besant nagar" or')).toBe(true);
    const all = keywords.join(" or ");
    for (const area of south.areas) expect(all).toContain(area.toLowerCase());
  });
});

describe("UT-ai-zone-search: reading a zone", () => {
  it("reads every keyword in the zone's city, keeps the zone's areas only, once each, sorted as asked", async () => {
    const velachery = listingRow({ short_id: "a1", locality: "Velachery", price: 9_000_000 });
    const adyar = listingRow({ short_id: "b2", locality: "Adyar", price: 7_000_000 });
    const outside = listingRow({ short_id: "c3", locality: "Anna Nagar", price: 5_000_000 });
    getSearchResults.mockImplementation(async () => found([velachery, outside, adyar]));
    const results = await readHomes(
      { ...BASE, sort: "price_asc", locality: "South Chennai", bhk: 3 },
      { guest: false, city: "chennai" },
    );
    const keywords = zoneKeywords(south);
    expect(getSearchResults).toHaveBeenCalledTimes(keywords.length);
    for (const [index, keyword] of keywords.entries()) {
      expect(getSearchResults.mock.calls[index]).toEqual([
        { ...BASE, sort: "price_asc", bhk: 3, keyword },
        { guest: false, city: "chennai" },
      ]);
    }
    expect(results.status === "ok" ? results.homes.map((home) => home.short_id) : []).toEqual([
      "b2",
      "a1",
    ]);
    expect(results.status === "ok" ? results.total : -1).toBe(2);
  });

  it("reads a zone put in the city field in its own city", async () => {
    getSearchResults.mockResolvedValue(found([]));
    await readHomes({ ...BASE }, { city: "southchennai" });
    expect(getSearchResults.mock.calls[0]?.[1]).toEqual({ city: "chennai" });
  });

  it("keeps a keyword of the customer's own in one read, then keeps the zone's areas", async () => {
    const inside = listingRow({ short_id: "a1", locality: "Perungudi" });
    const outside = listingRow({ short_id: "c3", locality: "Porur" });
    getSearchResults.mockResolvedValue(found([inside, outside]));
    const results = await readHomes(
      { ...BASE, locality: "OMR", keyword: "sea view" },
      { city: "chennai" },
    );
    expect(getSearchResults).toHaveBeenCalledTimes(1);
    expect(getSearchResults.mock.calls[0]?.[0]).toEqual({ ...BASE, keyword: "sea view" });
    expect(results.status === "ok" ? results.homes.map((home) => home.short_id) : []).toEqual([
      "a1",
    ]);
  });

  it("fails when one read fails", async () => {
    getSearchResults.mockResolvedValueOnce(found([])).mockResolvedValueOnce({ status: "failed" });
    expect(await readHomes({ ...BASE, locality: "South Chennai" }, {})).toEqual({
      status: "failed",
    });
  });

  it("leaves an ordinary search exactly as the results page reads it", async () => {
    getSearchResults.mockResolvedValue(found([listingRow()]));
    await readHomes({ ...BASE, locality: "Velachery" }, { guest: true, city: "chennai" });
    expect(getSearchResults).toHaveBeenCalledWith(
      { ...BASE, locality: "Velachery" },
      { guest: true, city: "chennai" },
    );
  });
});
