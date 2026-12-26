import { describe, expect, it } from "vitest";
import {
  countProjectFilters,
  parseProjectFilters,
  PROJECT_SEARCH_ADDRESS_NAME,
  projectFiltersToQuery,
} from "../filter-schemas";

describe("projectFiltersToQuery", () => {
  it("writes nothing for the defaults", () => {
    expect(projectFiltersToQuery(parseProjectFilters({}))).toBe("");
    expect(projectFiltersToQuery(parseProjectFilters({ sort: "featured" }))).toBe("");
  });

  it("writes set fields in a fixed order, so one search has one address", () => {
    const filters = parseProjectFilters({
      sort: "newest",
      bhk: "2",
      [PROJECT_SEARCH_ADDRESS_NAME]: "lake",
      max: "7500000",
    });
    expect(projectFiltersToQuery(filters)).toBe("q=lake&bhk=2&max=7500000&sort=newest");
  });

  it("round-trips through the parser", () => {
    const filters = parseProjectFilters({
      area: "South Chennai",
      type: "plot",
      status: "new_launch",
    });
    const query = Object.fromEntries(new URLSearchParams(projectFiltersToQuery(filters)));
    expect(parseProjectFilters(query)).toEqual(filters);
  });
});

describe("countProjectFilters", () => {
  it("counts the filters and not the sort", () => {
    expect(countProjectFilters(parseProjectFilters({ sort: "newest" }))).toBe(0);
    expect(
      countProjectFilters(
        parseProjectFilters({ [PROJECT_SEARCH_ADDRESS_NAME]: "a", bhk: "2", sort: "newest" }),
      ),
    ).toBe(2);
  });
});
