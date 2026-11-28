import { describe, expect, it, vi } from "vitest";

// UT-ai-listing-points (ADR-222): a home's public point as PostgREST may send it, GeoJSON or hex EWKB.

vi.mock("server-only", () => ({}));
vi.mock("@/server/supabase/server", () => ({ createServerSupabase: vi.fn() }));
const { pointOf } = await import("../listing-points");

/** A point in extended well-known binary, little endian, with SRID 4326, as hex. */
function ewkb(lng: number, lat: number): string {
  const buffer = new DataView(new ArrayBuffer(25));
  buffer.setUint8(0, 1);
  buffer.setUint32(1, 0x20000001, true);
  buffer.setUint32(5, 4326, true);
  buffer.setFloat64(9, lng, true);
  buffer.setFloat64(17, lat, true);
  return Array.from(new Uint8Array(buffer.buffer), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

describe("UT-ai-listing-points: reading a point", () => {
  it("reads GeoJSON and hex EWKB, longitude first", () => {
    expect(pointOf({ type: "Point", coordinates: [80.2206, 13.0067] })).toEqual({
      lat: 13.0067,
      lng: 80.2206,
    });
    expect(pointOf(ewkb(80.2206, 13.0067))).toEqual({ lat: 13.0067, lng: 80.2206 });
  });

  it("gives null for anything else", () => {
    for (const value of [null, "", "zz", "0101", { type: "Polygon", coordinates: [] }, 42]) {
      expect(pointOf(value)).toBeNull();
    }
    expect(pointOf({ type: "Point", coordinates: [200, 13] })).toBeNull();
  });
});
