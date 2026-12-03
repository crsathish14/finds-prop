import { describe, expect, it } from "vitest";
import type { ProjectListItem } from "@/features/projects";
import { mixHomesAndProjects, type HomeEntry, type HomeProject } from "../mix";
import type { ListingRow } from "../schemas";

const home = (shortId: string, publishedAt: string | null): ListingRow => ({
  short_id: shortId,
  slug: `home-${shortId}`,
  listing_type: "sale",
  property_type: "apartment",
  title: `Home ${shortId}`,
  bhk: 3,
  bathrooms: 2,
  area_sqft: 1420,
  price: 12_500_000,
  locality: "Velachery",
  city: "Chennai",
  label: null,
  published_at: publishedAt,
  cover_path: null,
  cover_alt: null,
  ageDays: null,
});

const project = (slug: string, created: string): HomeProject => ({
  item: {
    slug,
    name: slug,
    developerName: "Kadal Homes",
    status: null,
    offerType: null,
    price: null,
    priceType: null,
    bhkOptions: [],
    locality: "Adyar",
    coverPath: null,
    featured: false,
  } satisfies ProjectListItem,
  createdAt: Date.parse(created),
});

const names = (entries: HomeEntry[]) =>
  entries.map((entry) => (entry.kind === "home" ? entry.home.short_id : entry.project.slug));

describe("UT-home-mix: homes and projects in one home row (ADR-232)", () => {
  it("puts them in one list, newest first, whichever kind is newer", () => {
    const entries = mixHomesAndProjects(
      [home("h-old", "2026-11-01T00:00:00Z"), home("h-new", "2026-11-05T00:00:00Z")],
      [project("p-mid", "2026-11-03T00:00:00Z")],
      8,
    );
    expect(names(entries)).toEqual(["h-new", "p-mid", "h-old"]);
  });

  it("keeps only the first six of Featured homes and the first eight of Newest", () => {
    const homes = Array.from({ length: 6 }, (_unused, index) =>
      home(`h${index}`, `2026-11-0${index + 1}T00:00:00Z`),
    );
    const projects = Array.from({ length: 6 }, (_unused, index) =>
      project(`p${index}`, `2026-10-0${index + 1}T00:00:00Z`),
    );
    expect(mixHomesAndProjects(homes, projects, 6)).toHaveLength(6);
    expect(mixHomesAndProjects(homes, projects, 8)).toHaveLength(8);
    // the six newest are the six homes: every project is older
    expect(
      names(mixHomesAndProjects(homes, projects, 6)).every((name) => name.startsWith("h")),
    ).toBe(true);
  });

  it("puts a home first when it is as new as a project, and keeps the database's order", () => {
    const entries = mixHomesAndProjects(
      [home("h1", "2026-11-01T00:00:00Z"), home("h2", "2026-11-01T00:00:00Z")],
      [project("p1", "2026-11-01T00:00:00Z"), project("p2", "2026-11-01T00:00:00Z")],
      8,
    );
    expect(names(entries)).toEqual(["h1", "h2", "p1", "p2"]);
  });

  it("puts a home with no publish date last", () => {
    const entries = mixHomesAndProjects(
      [home("h-none", null)],
      [project("p1", "2026-11-01T00:00:00Z")],
      8,
    );
    expect(names(entries)).toEqual(["p1", "h-none"]);
  });

  it("gives the other kind alone when one kind has nothing, and nothing when both have nothing", () => {
    expect(names(mixHomesAndProjects([], [project("p1", "2026-11-01T00:00:00Z")], 6))).toEqual([
      "p1",
    ]);
    expect(names(mixHomesAndProjects([home("h1", "2026-11-01T00:00:00Z")], [], 6))).toEqual(["h1"]);
    expect(mixHomesAndProjects([], [], 6)).toEqual([]);
  });
});
