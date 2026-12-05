import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: vi.fn(), cacheTag: vi.fn() }));
vi.mock("@/server/logger", () => ({ logger: { warn: vi.fn(), error: vi.fn() } }));
vi.mock("@/server/supabase/public", () => ({ createPublicSupabase: vi.fn() }));
vi.mock("@/server/supabase/server", () => ({ createServerSupabase: vi.fn() }));

const { parseExploreFloors, parseExploreProjects } = await import("../queries");

const row = {
  id: "00000000-0000-4000-a000-000000000001",
  slug: "sea-breeze",
  name: "Sea Breeze",
  builder_id: "00000000-0000-4000-b000-000000000001",
  builder_name: "Builder A",
  property_type: "apartment",
  project_status: "under_construction",
  locality: "Perungudi",
  city: "Chennai",
  latitude: 12.96,
  longitude: 80.24,
  total_units: 120,
  land_area_acres: 2.5,
  tower_count: 2,
  floor_count: 14,
  possession_date: "2027-06-01",
  cover_path: "a/b.webp",
  featured: true,
  sponsored: false,
  amenities: ["Swimming Pool", "Gym"],
};

describe("UT-explore-readers: the rows of the explore readers (ADR-233, ADR-235)", () => {
  it("turns a project row into the scene's shape", () => {
    expect(parseExploreProjects([row], "city")).toEqual([
      {
        id: row.id,
        slug: "sea-breeze",
        name: "Sea Breeze",
        builderId: row.builder_id,
        builderName: "Builder A",
        propertyType: "apartment",
        status: "under_construction",
        locality: "Perungudi",
        city: "Chennai",
        latitude: 12.96,
        longitude: 80.24,
        totalUnits: 120,
        landAreaAcres: 2.5,
        towerCount: 2,
        floorCount: 14,
        possessionDate: "2027-06-01",
        coverPath: "a/b.webp",
        featured: true,
        sponsored: false,
        amenities: ["Swimming Pool", "Gym"],
      },
    ]);
  });

  it("reads a missing or odd amenities list as none (rows from before the amenities change)", () => {
    const older = Object.fromEntries(Object.entries(row).filter(([key]) => key !== "amenities"));
    const projects = parseExploreProjects(
      [older, { ...row, amenities: "pool" }, { ...row, amenities: [1, 2] }],
      "city",
    );
    expect(projects.map((project) => project.amenities)).toEqual([[], [], []]);
  });

  it("keeps a row with an unknown type or status (drawn as an apartment), and skips a row without an id", () => {
    const projects = parseExploreProjects(
      [{ ...row, property_type: "castle", project_status: "?" }, { ...row, id: "nope" }, null],
      "city",
    );
    expect(projects).toHaveLength(1);
    expect(projects[0]).toMatchObject({ propertyType: null, status: null });
  });

  it("reads floors and skips a floor in the wrong shape; no prices", () => {
    const floors = parseExploreFloors([
      {
        floor: 3,
        available: 2,
        hold: 0,
        sold: 1,
        bhk: [2, 3],
        area_min_sqft: 1100,
        area_max_sqft: 1450,
        facings: ["East"],
      },
      { floor: "high" },
    ]);
    expect(floors).toEqual([
      {
        floor: 3,
        available: 2,
        hold: 0,
        sold: 1,
        bhk: [2, 3],
        areaMinSqft: 1100,
        areaMaxSqft: 1450,
        facings: ["East"],
      },
    ]);
    expect(parseExploreFloors("nonsense")).toEqual([]);
  });
});
