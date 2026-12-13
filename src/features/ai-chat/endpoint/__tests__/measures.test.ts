import { describe, expect, it } from "vitest";
import { chatIdOf, noMatchOf, topicOf } from "../measures";
import { createTurnMemory } from "../../state/memory";

// UT-ai-measures (owner, 29 Nov 2026, AI upgrade piece E): the facts the admin page counts, made by code only.

describe("UT-ai-measures: the chat id", () => {
  it("takes a UUID and nothing else", () => {
    expect(chatIdOf("0B9C4C1E-2F4A-4D7E-9B51-3C0D2A6F8E10")).toBe(
      "0b9c4c1e-2f4a-4d7e-9b51-3c0d2a6f8e10",
    );
    for (const value of [undefined, null, 12, "", "not-a-uuid", "my phone is 9840012345"]) {
      expect(chatIdOf(value)).toBeNull();
    }
  });
});

describe("UT-ai-measures: the topic", () => {
  it("names a message by the first tool that ran in the topic order, and other when none ran", () => {
    expect(topicOf(["search_projects"])).toBe("project_search");
    expect(topicOf(["search_properties", "get_property"])).toBe("home_search");
    expect(topicOf(["get_project", "propose_site_visit"])).toBe("site_visit");
    expect(topicOf(["search_content", "get_content_item"])).toBe("knowledge");
    expect(topicOf(["calculate_emi"])).toBe("loan_emi");
    expect(topicOf(["search_web"])).toBe("web_question");
    expect(topicOf(["area_rates"])).toBe("area_rates");
    expect(topicOf([])).toBe("other");
  });

  it("is always a word the table accepts", () => {
    for (const tools of [
      ["search_jobs"],
      ["nearby_places"],
      ["research_builder"],
      ["unknown_tool"],
    ]) {
      expect(topicOf(tools)).toMatch(/^[a-z][a-z_]*$/u);
    }
  });
});

describe("UT-ai-measures: a search that found nothing", () => {
  it("keeps the tool and the known filters only, text cut short and numbers whole", () => {
    expect(
      noMatchOf({
        tool: "search_properties",
        filters: {
          locality: "  KK   Nagar ",
          city: null,
          bhk: 3,
          maxPrice: 8_000_000.5,
          keyword: "call me on 98400 12345",
          preferAmenities: ["gym"],
          listingType: "sale",
          minPrice: -1,
        },
      }),
    ).toEqual({
      tool: "search_properties",
      locality: "KK Nagar",
      bhk: 3,
      maxPrice: 8_000_000,
      listingType: "sale",
    });
    expect(noMatchOf({ tool: "search_projects", filters: { locality: "x".repeat(200) } })).toEqual({
      tool: "search_projects",
      locality: "x".repeat(60),
    });
    expect(noMatchOf(null)).toBeNull();
  });

  it("counts the kinds of a search under the one kind key, joined (ADR-246)", () => {
    expect(
      noMatchOf({
        tool: "search_properties",
        filters: { propertyTypes: ["villa", "house"], locality: "Adyar" },
      }),
    ).toEqual({ tool: "search_properties", locality: "Adyar", propertyType: "villa or house" });
    expect(noMatchOf({ tool: "search_properties", filters: { propertyTypes: null } })).toEqual({
      tool: "search_properties",
    });
  });

  it("is the last search of the message only when it found nothing", () => {
    const memory = createTurnMemory(null);
    const page = {
      tool: "search_projects" as const,
      filters: { locality: "Porur" },
      shown: [],
      place: false,
    };
    expect(memory.noMatch()).toBeNull();
    memory.record({ ...page, total: 0 });
    expect(memory.noMatch()).toEqual({ tool: "search_projects", filters: { locality: "Porur" } });
    memory.record({ ...page, total: 4, shown: ["kadal-vista"] });
    expect(memory.noMatch()).toBeNull();
  });
});
