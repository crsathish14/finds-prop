import "server-only";
import { unstable_rethrow } from "next/navigation";
import { logger } from "@/server/logger";
import { createServerSupabase } from "@/server/supabase/server";
import type { ListingPoint, ListingPointRead } from "./tools/nearby-places";

/**
 * Where a listed home or project is, for `nearby_places` (ADR-222). A home gives only its public point
 * (`public_location`, rounded to about 100 m, the one point visitors may read; ADR-017), never the owner's exact one. A
 * project gives its point. Both reads are the signed-in customer's own, of public columns only, so row security keeps
 * them to what a visitor may see. A failed read is logged without the id and reads as "not listed".
 */

function inRange(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

/**
 * A point as PostgREST may send a PostGIS column: GeoJSON (`{ type: "Point", coordinates: [lng, lat] }`) or extended
 * well-known binary in hex (byte order, type with the SRID flag, the SRID, then x and y). Anything else is null.
 */
export function pointOf(value: unknown): ListingPoint | null {
  if (typeof value === "object" && value !== null) {
    const shape = value as { type?: unknown; coordinates?: unknown };
    if (shape.type === "Point" && Array.isArray(shape.coordinates)) {
      const [lng, lat] = shape.coordinates as unknown[];
      return typeof lat === "number" && typeof lng === "number" && inRange(lat, lng)
        ? { lat, lng }
        : null;
    }
    return null;
  }
  if (typeof value !== "string" || !/^(?:[0-9a-f]{2})+$/i.test(value)) return null;
  const bytes = Uint8Array.from(value.match(/../g) ?? [], (pair) => Number.parseInt(pair, 16));
  if (bytes.length < 21) return null;
  const view = new DataView(bytes.buffer);
  const little = bytes[0] === 1;
  const type = view.getUint32(1, little);
  if ((type & 0xff) !== 1) return null;
  const offset = (type & 0x20000000) !== 0 ? 9 : 5;
  if (bytes.length < offset + 16) return null;
  const lng = view.getFloat64(offset, little);
  const lat = view.getFloat64(offset + 8, little);
  return inRange(lat, lng) ? { lat, lng } : null;
}

export async function getHomePoint(shortId: string): Promise<ListingPointRead> {
  try {
    const { data, error } = await (
      await createServerSupabase()
    )
      .from("properties")
      .select("short_id, public_location")
      .eq("short_id", shortId)
      .eq("status", "approved")
      .maybeSingle();
    if (error) {
      logger.warn("home point could not be read", { errorCode: error.code });
      return null;
    }
    if (data === null) return null;
    return pointOf(data.public_location) ?? "no_position";
  } catch (error) {
    unstable_rethrow(error);
    logger.warn("home point could not be read", {});
    return null;
  }
}

export async function getProjectPoint(slug: string): Promise<ListingPointRead> {
  try {
    const { data, error } = await (
      await createServerSupabase()
    )
      .from("projects")
      .select("slug, latitude, longitude")
      .eq("slug", slug)
      .maybeSingle();
    if (error) {
      logger.warn("project point could not be read", { errorCode: error.code });
      return null;
    }
    if (data === null) return null;
    const { latitude, longitude } = data as { latitude: unknown; longitude: unknown };
    return typeof latitude === "number" &&
      typeof longitude === "number" &&
      inRange(latitude, longitude)
      ? { lat: latitude, lng: longitude }
      : "no_position";
  } catch (error) {
    unstable_rethrow(error);
    logger.warn("project point could not be read", {});
    return null;
  }
}
