import { describe, expect, it } from "vitest";
import { CITY_ZONES } from "@/config/zones";
import { findZone, inZone, zoneIn, type Zone } from "../zones";

// UT-ai-zones (ADR-224): the parts of a city a customer may name, and which listed areas lie in them.

const south = CITY_ZONES.find((zone) => zone.name === "South Chennai") as Zone;

describe("UT-ai-zones: naming a zone", () => {
  it("reads the zone's name with the city in either order, any case and spacing", () => {
    for (const words of ["South Chennai", "chennai south", "SOUTH  CHENNAI", "southchennai"]) {
      expect(zoneIn(CITY_ZONES, words, null)?.name).toBe("South Chennai");
    }
  });

  it("reads a direction alone only when the city is known", () => {
    expect(zoneIn(CITY_ZONES, "south", "chennai")?.name).toBe("South Chennai");
    expect(zoneIn(CITY_ZONES, "south", null)).toBeNull();
    expect(zoneIn(CITY_ZONES, "south", "madurai")).toBeNull();
  });

  it("reads a zone with its own name and its other names", () => {
    expect(zoneIn(CITY_ZONES, "OMR", null)?.name).toBe("OMR");
    expect(zoneIn(CITY_ZONES, "Old Mahabalipuram Road", "chennai")?.name).toBe("OMR");
    expect(zoneIn(CITY_ZONES, "தென் சென்னை", null)?.name).toBe("South Chennai");
  });

  it("is no zone for an area, a city, another city's search or nothing", () => {
    expect(zoneIn(CITY_ZONES, "Velachery", "chennai")).toBeNull();
    expect(zoneIn(CITY_ZONES, "Chennai", null)).toBeNull();
    expect(zoneIn(CITY_ZONES, "OMR", "madurai")).toBeNull();
    expect(zoneIn(CITY_ZONES, "", "chennai")).toBeNull();
    expect(zoneIn(CITY_ZONES, null, "chennai")).toBeNull();
  });

  it("reads the zones through one function", async () => {
    expect((await findZone("South Chennai", null))?.areas).toContain("Velachery");
  });
});

describe("UT-ai-zones: an area in a zone", () => {
  it("holds a locality that names one of its areas as whole words", () => {
    expect(inZone(south, "Velachery")).toBe(true);
    expect(inZone(south, "velachery main road")).toBe(true);
    expect(inZone(south, "Besant  Nagar")).toBe(true);
  });

  it("holds no other area, and no empty locality", () => {
    expect(inZone(south, "Anna Nagar")).toBe(false);
    expect(inZone(south, "Ashok Nagar")).toBe(false);
    expect(inZone(south, null)).toBe(false);
    expect(inZone(south, "")).toBe(false);
  });
});

describe("UT-ai-zones: the list", () => {
  it("gives every zone a city key, a name and areas, with no area twice in one zone", () => {
    for (const zone of CITY_ZONES) {
      expect(zone.city).toMatch(/^[a-z0-9]+$/);
      expect(zone.name.trim()).not.toBe("");
      expect(zone.areas.length).toBeGreaterThan(0);
      expect(new Set(zone.areas.map((area) => area.toLowerCase())).size).toBe(zone.areas.length);
    }
  });
});
