import { describe, expect, it, vi } from "vitest";
import { projectListItem, TOOL_CONTEXT } from "./fixtures";

// UT-ai-nothing-found (ADR-216 amendment of 13 Dec 2026, AI first-time buyer plan step 2): the counting behind a search
// that found nothing: the nearby areas within 15 km grouped by locality with their counts and distances, nearest first,
// and the other kinds. Pure, but for the centre, whose read is a stand-in. Every place and count is made up.

const getLocalityCentre = vi.fn();
vi.mock("server-only", () => ({}));
vi.mock("../../ranking/reads.server", () => ({ getLocalityCentre }));

const {
  centreOf,
  groupNearbyAreas,
  kindsNotAsked,
  NEARBY_AREAS_KM,
  nearbyAreasOutput,
  otherKindsOutput,
  projectsNear,
  sameLocality,
} = await import("../nothing-found");

const plot = (locality: string | null, km: number) => ({ locality, km, kinds: ["plot" as const] });
const notNungambakkam = sameLocality("Nungambakkam");

describe("UT-ai-nothing-found: the nearby areas", () => {
  it("reaches 15 km, the widest circle the search widens to", () => {
    expect(NEARBY_AREAS_KM).toBe(15);
  });

  it("groups by area, spelling-proof, with how many and the nearest one's distance, nearest first", () => {
    const areas = groupNearbyAreas(
      [
        plot("Valasaravakkam", 7.84),
        plot("Ashok Nagar", 4.51),
        plot("ashok  nagar", 4.04),
        plot("Ashok Nagar", 5.2),
        plot("Porur", 9.5),
      ],
      notNungambakkam,
    );
    expect(areas).toEqual([
      { name: "Ashok Nagar", count: 3, distanceKm: 4, kinds: ["plot"] },
      { name: "Valasaravakkam", count: 1, distanceKm: 7.8, kinds: ["plot"] },
      { name: "Porur", count: 1, distanceKm: 9.5, kinds: ["plot"] },
    ]);
  });

  it("keeps at most three, and at the same distance puts the bigger count first", () => {
    const areas = groupNearbyAreas(
      [
        plot("Kodambakkam", 6.04),
        plot("Vadapalani", 6.01),
        plot("Vadapalani", 6.3),
        plot("Saidapet", 3),
        plot("Guindy", 12),
      ],
      notNungambakkam,
    );
    expect(areas.map((area) => [area.name, area.count, area.distanceKm])).toEqual([
      ["Saidapet", 1, 3],
      ["Vadapalani", 2, 6],
      ["Kodambakkam", 1, 6],
    ]);
  });

  it("leaves out the area asked, a listing with no area, and anything beyond 15 km", () => {
    const areas = groupNearbyAreas(
      [
        plot("Nungambakkam High Road", 0.4),
        plot(null, 1),
        plot("  ", 1),
        plot("Tambaram", 19.9),
        plot("Chromepet", 15.01),
        plot("Velachery", Number.POSITIVE_INFINITY),
        plot("Guindy", 15),
      ],
      notNungambakkam,
    );
    expect(areas.map((area) => area.name)).toEqual(["Guindy"]);
  });

  it("names the kinds found there, and every kind asked when one was asked", () => {
    const areas = groupNearbyAreas(
      [
        { locality: "Adyar", km: 5, kinds: ["villa"] },
        { locality: "Porur", km: 9, kinds: [] },
      ],
      notNungambakkam,
    );
    expect(nearbyAreasOutput(areas, ["villa", "house"])).toEqual([
      { count: 1, distanceKm: 5, propertyTypes: ["villa"], untrustedText: { name: "Adyar" } },
      {
        count: 1,
        distanceKm: 9,
        propertyTypes: ["villa", "house"],
        untrustedText: { name: "Porur" },
      },
    ]);
    expect(nearbyAreasOutput(areas, ["villa"])[0]?.propertyTypes).toEqual(["villa"]);
    expect(nearbyAreasOutput(areas, null)[0]?.propertyTypes).toEqual([]);
  });

  it("cleans an area's name as third-party text and drops one left empty", () => {
    const output = nearbyAreasOutput(
      [
        { name: "Ashok\u0000 Nagar\n", count: 2, distanceKm: 4, kinds: [] },
        { name: "\u0000", count: 1, distanceKm: 5, kinds: [] },
      ],
      ["plot"],
    );
    expect(output).toHaveLength(1);
    expect(output[0]?.untrustedText.name).not.toMatch(/[\u0000\n]/u);
  });

  it("takes the projects of the stock that fit and lie within 15 km, with the kinds asked", () => {
    const projects = [
      projectListItem({ slug: "near", locality: "Valasaravakkam" }),
      projectListItem({ slug: "far", locality: "Tambaram" }),
      projectListItem({ slug: "nowhere", locality: "Porur" }),
      projectListItem({ slug: "other-kind", locality: "Kilpauk" }),
    ];
    const points: Record<string, { lat: number; lng: number } | null> = {
      near: { lat: 13.04, lng: 80.17 },
      far: { lat: 12.93, lng: 80.11 },
      nowhere: null,
      "other-kind": { lat: 13.08, lng: 80.24 },
    };
    const stock = {
      projects,
      extraOf: () => undefined,
      pointOf: (project: (typeof projects)[number]) => points[project.slug] ?? null,
      kindsOf: () => ["plot" as const, "villa" as const],
      fits: () => true,
    };
    const near = projectsNear(
      stock,
      { lat: 13.0569, lng: 80.2425 },
      (project) => project.slug !== "other-kind",
      ["plot"],
    );
    expect(near).toEqual([{ locality: "Valasaravakkam", km: expect.any(Number), kinds: ["plot"] }]);
    expect(near[0]?.km).toBeLessThan(NEARBY_AREAS_KM);
  });
});

describe("UT-ai-nothing-found: the other kinds", () => {
  it("asks about every kind not asked for, and none when any kind was asked", () => {
    expect(kindsNotAsked(["plot"])).toEqual(["apartment", "villa", "house", "commercial"]);
    expect(kindsNotAsked(["villa", "house"])).toEqual(["apartment", "plot", "commercial"]);
    expect(kindsNotAsked(null)).toEqual([]);
  });

  it("adds the homes and the projects of each kind, leaves out a kind with none, in the site's order", () => {
    expect(
      otherKindsOutput([
        { kind: "commercial", count: 1 },
        { kind: "apartment", count: 4 },
        { kind: "villa", count: 0 },
        { kind: "apartment", count: 1 },
      ]),
    ).toEqual([
      { propertyType: "apartment", count: 5 },
      { propertyType: "commercial", count: 1 },
    ]);
  });
});

describe("UT-ai-nothing-found: the centre of the area asked", () => {
  it("reads it as the signed-in customer, and for a guest from the projects already read", async () => {
    getLocalityCentre.mockResolvedValue({ lat: 1, lng: 2 });
    await centreOf("Nungambakkam", null, TOOL_CONTEXT);
    expect(getLocalityCentre).toHaveBeenLastCalledWith("Nungambakkam", expect.any(Function));
    const stock = {
      projects: [
        projectListItem({ slug: "a", locality: "Nungambakkam" }),
        projectListItem({ slug: "b", locality: "Adyar" }),
      ],
      extraOf: () => undefined,
      pointOf: (project: { slug: string }) => (project.slug === "a" ? { lat: 13, lng: 80 } : null),
      kindsOf: () => [],
      fits: () => true,
    };
    await centreOf("Nungambakkam", stock, { ...TOOL_CONTEXT, signedIn: false });
    expect(getLocalityCentre).toHaveBeenLastCalledWith("Nungambakkam", expect.any(Function), [
      { lat: 13, lng: 80, locality: "Nungambakkam" },
    ]);
    // A guest with no stock gets the curated point only: no table read.
    await centreOf("Nungambakkam", null, { ...TOOL_CONTEXT, signedIn: false });
    expect(getLocalityCentre).toHaveBeenLastCalledWith("Nungambakkam", expect.any(Function), []);
  });
});
