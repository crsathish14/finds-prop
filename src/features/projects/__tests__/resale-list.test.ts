import { describe, expect, it } from "vitest";
import { parseSearchParams, type ListingRow } from "@/features/search";
import { PROJECT_PRIME_DEFAULTS } from "@/lib/project-prime";
import type { ProjectKind } from "../queries";
import { mergeListings, resaleProjects, type RankedProject } from "../resale-list";
import type { ProjectListItem } from "../types";

// UT-project-resale-list (ADR-277). Fictional projects only.
function project(slug: string, extra: Partial<ProjectListItem> = {}): ProjectListItem {
  return {
    slug,
    name: slug,
    developerName: "Kadal Homes",
    status: "ready_to_move",
    offerType: null,
    saleType: "resale",
    price: 7_500_000,
    priceType: "basic",
    bhkOptions: [2, 3],
    locality: "Velachery",
    coverPath: null,
    featured: false,
    ...extra,
  };
}

const rented = (slug: string, extra: Partial<ProjectListItem> = {}) =>
  project(slug, {
    offerType: "rent",
    saleType: null,
    price: 28_000,
    priceType: "rent_per_month",
    ...extra,
  });

const kind = (extra: Partial<ProjectKind> = {}): ProjectKind => ({
  projectType: "residential",
  propertyType: "apartment",
  areaMinSqft: null,
  areaMaxSqft: null,
  createdAt: null,
  ...extra,
});

function found(
  projects: ProjectListItem[],
  raw: Record<string, string> = {},
  extras: Record<string, ProjectKind> = {},
): string[] {
  return resaleProjects(projects, parseSearchParams(raw), {
    extras: new Map(Object.entries(extras)),
    primeRules: PROJECT_PRIME_DEFAULTS,
    radiusKm: 5,
  }).map((item) => item.project.slug);
}

describe("which projects Resale and rent lists", () => {
  const list = [
    project("resale"),
    project("new", { saleType: "new" }),
    project("unmarked", { saleType: null }),
    rented("rent"),
    rented("office-rent", { offerType: "rent" }),
  ];

  it("lists resales and projects for rent, never a new project", () => {
    expect(found(list)).toEqual(["resale", "rent", "office-rent"]);
  });

  it("gives resales to a buy search and projects for rent to a rent search", () => {
    expect(found(list, { listingType: "sale" })).toEqual(["resale"]);
    expect(found(list, { listingType: "rent" })).toEqual(["rent", "office-rent"]);
  });

  it("narrows by the builder's word for the kind, and by bedrooms", () => {
    const projects = [project("flat"), project("villa"), project("office")];
    const extras = {
      flat: kind(),
      villa: kind({ propertyType: "villa" }),
      office: kind({ projectType: "commercial", propertyType: "office" }),
    };
    expect(found(projects, { propertyType: "apartment" }, extras)).toEqual(["flat"]);
    expect(found(projects, { propertyType: "commercial" }, extras)).toEqual(["office"]);
    expect(found(projects, { propertyType: "house" }, extras)).toEqual([]);
    expect(found([project("two", { bhkOptions: [2] })], { bhk: "3" })).toEqual([]);
  });

  it("matches a budget on the total, estimated for a price per sq ft, never without a price", () => {
    const projects = [
      project("cheap", { price: 4_000_000 }),
      project("dear", { price: 20_000_000 }),
      project("per-sqft", { price: 5_000, priceType: "per_sqft" }),
      project("per-sqft-no-size", { price: 5_000, priceType: "per_sqft" }),
      project("no-price", { price: null, priceType: null }),
    ];
    const extras = { "per-sqft": kind({ areaMinSqft: 800, areaMaxSqft: 1200 }) };
    expect(found(projects, { maxPrice: "5000000" }, extras)).toEqual(["cheap", "per-sqft"]);
    expect(found(projects, { minPrice: "10000000" }, extras)).toEqual(["dear"]);
  });

  it("finds a project by locality, by the picked place's name or within the radius", () => {
    const projects = [
      project("named", { locality: "Anna Nagar West" }),
      project("near", { locality: "Shenoy Nagar" }),
      project("far", { locality: "Tambaram" }),
    ];
    const extras = {
      near: kind({ latitude: 13.08, longitude: 80.22 }),
      far: kind({ latitude: 12.92, longitude: 80.12 }),
    };
    expect(found(projects, { locality: "anna nagar" }, extras)).toEqual(["named"]);
    expect(found(projects, { place: "Anna Nagar", lat: "13.085", lng: "80.21" }, extras)).toEqual([
      "named",
      "near",
    ]);
  });

  it("matches every keyword in the name, locality or developer", () => {
    const projects = [project("lake view"), project("hill view")];
    expect(found(projects, { ["q"]: "lake velachery" })).toEqual(["lake view"]);
    expect(found(projects, { ["q"]: "kadal" })).toEqual(["lake view", "hill view"]);
  });

  it("reads the labels: the blue tick, the Prime amounts and a budget price", () => {
    const projects = [
      project("ticked", { featured: true }),
      project("prime", { price: 900_000_000 }),
      project("budget", { price: 3_000_000 }),
    ];
    expect(found(projects, { label: "featured" })).toEqual(["ticked"]);
    expect(found(projects, { label: "prime" })).toEqual(["prime"]);
    expect(found(projects, { label: "budget" })).toEqual(["budget"]);
  });
});

describe("the order of the projects", () => {
  const projects = [
    project("old", { price: 9_000_000 }),
    project("new", { price: 3_000_000 }),
    project("unknown", { price: null, priceType: null }),
  ];
  const extras = {
    old: kind({ createdAt: "2026-01-01T00:00:00Z", areaMaxSqft: 2000 }),
    new: kind({ createdAt: "2027-01-01T00:00:00Z", areaMaxSqft: 900 }),
  };

  it("is newest first, then by price or by size, with the unknown last", () => {
    expect(found(projects, {}, extras)).toEqual(["new", "old", "unknown"]);
    expect(found(projects, { sort: "price_asc" }, extras)).toEqual(["new", "old", "unknown"]);
    expect(found(projects, { sort: "price_desc" }, extras)).toEqual(["old", "new", "unknown"]);
    expect(found(projects, { sort: "area_desc" }, extras)).toEqual(["old", "new", "unknown"]);
  });
});

describe("mergeListings", () => {
  const home = (id: string, price: number) =>
    ({ short_id: id, price, published_at: "2026-06-01T00:00:00Z" }) as ListingRow;
  const ranked = (slug: string, rank: number | null): RankedProject => ({
    project: project(slug),
    rank,
  });
  const names = (
    homes: ListingRow[],
    projects: RankedProject[],
    raw: Record<string, string>,
    limit = 12,
  ) =>
    mergeListings(homes, projects, parseSearchParams(raw), limit).map((item) =>
      item.kind === "home" ? item.home.short_id : item.project.slug,
    );

  it("merges the two in the order of the search, a home first on a tie", () => {
    const homes = [home("h1", 100), home("h2", 300)];
    const projects = [ranked("p1", 100), ranked("p2", 200), ranked("p3", null)];
    expect(names(homes, projects, { sort: "price_asc" })).toEqual(["h1", "p1", "p2", "h2", "p3"]);
  });

  it("stops at the number asked for, and takes either list alone", () => {
    const projects = [ranked("p1", 1), ranked("p2", 2)];
    expect(names([home("h1", 100)], projects, { sort: "price_asc" }, 2)).toEqual(["p1", "p2"]);
    expect(names([], projects, {})).toEqual(["p1", "p2"]);
    expect(names([home("h1", 100)], [], {})).toEqual(["h1"]);
  });
});
