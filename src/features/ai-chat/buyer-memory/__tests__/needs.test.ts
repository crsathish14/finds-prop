import { describe, expect, it } from "vitest";
import { PROJECT_STATUSES } from "@/features/projects/schemas";
import {
  BUYER_MEMORY_LIST_MAX,
  BUYER_STATUSES,
  NO_NEEDS,
  buyerNudgeOf,
  hasNeeds,
  isListingKey,
  mayAskConsent,
  needsFromSearch,
  newestFirst,
  noteIsSafe,
  type BuyerMemory,
} from "../needs";

// UT-ai-buyer-memory-needs (ADR-249): what the chat may remember about a buyer who agreed, from the filters a search
// ran with, and the rules for the question and the lists. Every place, home and word here is made up.

const ROW: BuyerMemory = {
  needs: NO_NEEDS,
  liked: [],
  likedKinds: [],
  skipped: [],
  consentedAt: null,
  declinedAt: null,
};

const NOW = new Date("2026-12-13T10:00:00.000Z");
const daysBefore = (days: number) => new Date(NOW.getTime() - days * 86_400_000).toISOString();

describe("UT-ai-buyer-memory-needs: the needs of a search", () => {
  it("keeps the areas, city, kinds, bedrooms, budget and buy or rent of a home search", () => {
    expect(
      needsFromSearch("search_properties", {
        listingType: "rent",
        propertyTypes: ["apartment", "apartment", "villa", "castle"],
        bhk: 2,
        minPrice: 15_000,
        maxPrice: 30_000,
        city: "Chennai",
        locality: "Adyar",
        preferLocalities: ["adyar", "Besant Nagar"],
        keyword: "near my office",
      }),
    ).toEqual({
      areas: ["Adyar", "Besant Nagar"],
      city: "Chennai",
      kinds: ["apartment", "villa"],
      bedrooms: 2,
      budgetMin: 15_000,
      budgetMax: 30_000,
      deal: "rent",
    });
  });

  it("keeps a project search's status, never its listing type", () => {
    expect(
      needsFromSearch("search_projects", {
        status: "ready_to_move",
        listingType: "sale",
        locality: "Porur",
      }),
    ).toEqual({ areas: ["Porur"], status: "ready_to_move" });
  });

  it("leaves out what was not asked, a place it searched around, free words and odd values", () => {
    expect(
      needsFromSearch("search_properties", {
        listingType: null,
        propertyTypes: null,
        bhk: 7,
        minPrice: -1,
        maxPrice: 1.5,
        place: "Tidel Park",
        keyword: "salary 90000",
        locality: "call 98765 43210",
        city: "x@example.com",
      }),
    ).toEqual({});
  });

  it("keeps at most five areas", () => {
    const needs = needsFromSearch("search_properties", {
      locality: "One",
      preferLocalities: ["Two", "Three", "Four", "Five", "Six"],
    });
    expect(needs.areas).toEqual(["One", "Two", "Three", "Four", "Five"]);
  });
});

describe("UT-ai-buyer-memory-needs: a note never holds income or a contact", () => {
  it.each(["family of four, office in Guindy", "two school-going kids, parents stay with us"])(
    "keeps %j",
    (note) => {
      expect(noteIsSafe(note)).toBe(true);
    },
  );

  it.each([
    "salary 90k a month",
    "income about 1 lakh",
    "take home 80000",
    "CTC 12 LPA",
    "budget ₹50 L",
    "call me on 98765 43210",
    "mail me at someone@example.com",
    "",
    "x".repeat(121),
  ])("refuses %j", (note) => {
    expect(noteIsSafe(note)).toBe(false);
  });
});

describe("UT-ai-buyer-memory-needs: when the question may come", () => {
  it("asks a customer with no row, never one who agreed", () => {
    expect(mayAskConsent(null, NOW)).toBe(true);
    expect(mayAskConsent({ ...ROW, consentedAt: daysBefore(1) }, NOW)).toBe(false);
  });

  it("waits 90 days after a No, thanks", () => {
    expect(mayAskConsent({ ...ROW, declinedAt: daysBefore(89) }, NOW)).toBe(false);
    expect(mayAskConsent({ ...ROW, declinedAt: daysBefore(90) }, NOW)).toBe(true);
    expect(mayAskConsent({ ...ROW, declinedAt: "not a date" }, NOW)).toBe(false);
  });
});

describe("UT-ai-buyer-memory-needs: the lists and the nudge", () => {
  it("merges newest first, each once, at most thirty", () => {
    expect(newestFirst(["home:b", "home:a"], ["home:a", "home:c"])).toEqual([
      "home:b",
      "home:a",
      "home:c",
    ]);
    const many = Array.from({ length: 40 }, (_, index) => `home:h${index}`);
    expect(newestFirst(many, [])).toHaveLength(BUYER_MEMORY_LIST_MAX);
  });

  it("knows a listing key", () => {
    expect(isListingKey("home:k3x9a2bd")).toBe(true);
    expect(isListingKey("project:kadal-vista")).toBe(true);
    expect(isListingKey("person:someone")).toBe(false);
  });

  it("gives a nudge only for a buyer who agreed and has something to nudge with", () => {
    expect(buyerNudgeOf(null)).toBeNull();
    expect(buyerNudgeOf({ ...ROW, skipped: ["home:a"] })).toBeNull();
    expect(buyerNudgeOf({ ...ROW, consentedAt: daysBefore(1) })).toBeNull();
    const nudge = buyerNudgeOf({
      ...ROW,
      consentedAt: daysBefore(1),
      skipped: ["home:a"],
      likedKinds: ["villa"],
    });
    expect(nudge?.skipped.has("home:a")).toBe(true);
    expect(nudge?.likedKinds.has("villa")).toBe(true);
  });

  it("says whether there is anything to say back", () => {
    expect(hasNeeds(ROW)).toBe(false);
    expect(hasNeeds({ ...ROW, needs: { ...NO_NEEDS, bedrooms: 3 } })).toBe(true);
    expect(hasNeeds({ ...ROW, liked: ["home:a"] })).toBe(true);
  });

  it("keeps the same project statuses as the projects feature", () => {
    expect([...BUYER_STATUSES]).toEqual([...PROJECT_STATUSES]);
  });
});
