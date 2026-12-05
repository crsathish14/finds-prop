import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { CACHE_TAGS } from "@/lib/cache-tags";
import { logger } from "@/server/logger";
import { createPublicSupabase } from "@/server/supabase/public";
import { createServerSupabase } from "@/server/supabase/server";
import { checkElevation, type ElevationDescription } from "./elevation/schema";
import { exploreFloorRowSchema, exploreProjectRowSchema, type ExploreProjectRow } from "./schemas";
import type { ExploreFloor, ExploreProject } from "./types";

/**
 * The reads of the explore page (ADR-233, ADR-235). The city is a list, so it is read with the visitor's own session
 * and no shared cache, and only a signed-in visitor may read it (ADR-171, D1). A builder's world and a project's
 * floors are open to guests and cached for minutes, like the builder page. A failed read is logged by its code only
 * and gives nothing, so the page falls back to an empty scene instead of an error.
 */

/**
 * A stored building description (ADR-237), read with the same rules the admin's save used. A missing one is none; one
 * that fails the rules (a row written by hand, or rules changed since) is dropped, so the project only falls back to
 * its guessed tower. The floors are not checked here: the plan draws what fits the project's G + N today.
 */
export function elevationOf(value: unknown): ElevationDescription | null {
  if (value === null || value === undefined) return null;
  const check = checkElevation(value);
  return check.ok ? check.description : null;
}

/** The scene's shape of one project row. */
export function toExploreProject(row: ExploreProjectRow): ExploreProject {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    builderId: row.builder_id,
    builderName: row.builder_name,
    propertyType: row.property_type,
    status: row.project_status,
    locality: row.locality ?? "",
    city: row.city ?? "",
    latitude: row.latitude,
    longitude: row.longitude,
    totalUnits: row.total_units,
    landAreaAcres: row.land_area_acres,
    towerCount: row.tower_count,
    floorCount: row.floor_count,
    possessionDate: row.possession_date,
    coverPath: row.cover_path,
    featured: row.featured,
    sponsored: row.sponsored,
    amenities: row.amenities,
    elevation: elevationOf(row.elevation),
  };
}

/** The projects of a reader's answer; rows in the wrong shape are skipped and counted. */
export function parseExploreProjects(data: unknown, section: string): ExploreProject[] {
  const projects: ExploreProject[] = [];
  let skipped = 0;
  let dropped = 0;
  for (const row of Array.isArray(data) ? data : []) {
    const parsed = exploreProjectRowSchema.safeParse(row);
    if (!parsed.success) {
      skipped += 1;
      continue;
    }
    const project = toExploreProject(parsed.data);
    const stored = parsed.data.elevation;
    if (project.elevation === null && stored !== null && stored !== undefined) dropped += 1;
    projects.push(project);
  }
  if (skipped > 0) logger.warn("explore projects skipped, wrong shape", { section, skipped });
  if (dropped > 0)
    logger.warn("explore building descriptions dropped, wrong shape", { section, dropped });
  return projects;
}

/** The floors of a reader's answer; rows in the wrong shape are skipped. */
export function parseExploreFloors(data: unknown): ExploreFloor[] {
  const floors: ExploreFloor[] = [];
  for (const row of Array.isArray(data) ? data : []) {
    const parsed = exploreFloorRowSchema.safeParse(row);
    if (!parsed.success) continue;
    floors.push({
      floor: parsed.data.floor,
      available: parsed.data.available,
      hold: parsed.data.hold,
      sold: parsed.data.sold,
      bhk: parsed.data.bhk,
      areaMinSqft: parsed.data.area_min_sqft,
      areaMaxSqft: parsed.data.area_max_sqft,
      facings: parsed.data.facings,
    });
  }
  return floors;
}

/** Every live project of a city with a map point, for a signed-in visitor (`explore_city`, their own session). */
export async function getExploreCity(cityKey: string): Promise<ExploreProject[]> {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("explore_city", { p_city: cityKey });
  if (error) {
    logger.error("the explore city could not be read", { errorCode: error.code });
    return [];
  }
  return parseExploreProjects(data, "city");
}

/** One active builder's live projects (`explore_builder`, open to guests). Cached for minutes. */
export async function getExploreBuilder(builderId: string): Promise<ExploreProject[]> {
  "use cache";
  cacheTag(CACHE_TAGS.projects);
  cacheLife("minutes");
  const { data, error } = await createPublicSupabase().rpc("explore_builder", {
    p_builder: builderId,
  });
  if (error) {
    logger.error("an explore builder could not be read", { errorCode: error.code });
    return [];
  }
  return parseExploreProjects(data, "builder");
}

/** One live project's floors: free, on hold and sold flats per floor, no prices (`explore_floors`). Cached for minutes. */
export async function getExploreFloors(projectId: string): Promise<ExploreFloor[]> {
  "use cache";
  cacheTag(CACHE_TAGS.projects);
  cacheLife("minutes");
  const { data, error } = await createPublicSupabase().rpc("explore_floors", {
    p_project: projectId,
  });
  if (error) {
    logger.error("explore floors could not be read", { errorCode: error.code });
    return [];
  }
  return parseExploreFloors(data);
}

/** One live project of a builder, in the scene's shape, for the project page's turntable; null when it is not live. */
export async function getExploreProject(
  builderId: string,
  slug: string,
): Promise<ExploreProject | null> {
  const projects = await getExploreBuilder(builderId);
  return projects.find((project) => project.slug === slug) ?? null;
}
