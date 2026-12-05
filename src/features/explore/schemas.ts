import { z } from "zod";

/**
 * The rows of the explore readers (ADR-233) and the inputs of the explore page (ADR-235). Zod only: the queries turn
 * the rows into the scene's own shapes (types.ts).
 */

const PROPERTY_TYPES = [
  "apartment",
  "villa",
  "plot",
  "vacant_land",
  "flat",
  "office",
  "co_working",
] as const;
const STATUSES = ["new_launch", "under_construction", "ready_to_move"] as const;

const count = z.coerce.number().int().min(0).nullable().catch(null);
const coordinate = z.coerce.number().finite().nullable().catch(null);

/** One project of `explore_city` / `explore_builder`. A value in an unknown shape becomes null, never a failure. */
export const exploreProjectRowSchema = z.object({
  id: z.uuid(),
  slug: z.string().min(1).max(200),
  name: z.string().min(1).max(200),
  builder_id: z.uuid(),
  builder_name: z.string().min(1).max(200),
  property_type: z.enum(PROPERTY_TYPES).nullable().catch(null),
  project_status: z.enum(STATUSES).nullable().catch(null),
  locality: z.string().max(200).nullable().catch(null),
  city: z.string().max(100).nullable().catch(null),
  latitude: coordinate,
  longitude: coordinate,
  total_units: count,
  land_area_acres: z.coerce.number().min(0).nullable().catch(null),
  tower_count: count,
  floor_count: count,
  possession_date: z.string().max(40).nullable().catch(null),
  cover_path: z.string().max(500).nullable().catch(null),
  featured: z.boolean().catch(false),
  sponsored: z.boolean().catch(false),
  /** The project's own amenities, free text as typed (at most 30 in the database). Missing or odd: none. */
  amenities: z.array(z.string().max(200)).max(40).catch([]),
  /**
   * The project's building description (ADR-237), as stored. Read with the description rules in queries.ts; one that
   * fails them is dropped there, so the project keeps its guessed tower. Missing (a reader from before PR 2): none.
   */
  elevation: z.unknown().optional(),
});
export type ExploreProjectRow = z.infer<typeof exploreProjectRowSchema>;

/** One floor of `explore_floors`. */
export const exploreFloorRowSchema = z.object({
  floor: z.coerce.number().int().min(0).max(200),
  available: z.coerce.number().int().min(0).catch(0),
  hold: z.coerce.number().int().min(0).catch(0),
  sold: z.coerce.number().int().min(0).catch(0),
  bhk: z.array(z.coerce.number().int().min(0).max(20)).catch([]),
  area_min_sqft: z.coerce.number().min(0).nullable().catch(null),
  area_max_sqft: z.coerce.number().min(0).nullable().catch(null),
  facings: z.array(z.string().max(20)).catch([]),
});
export type ExploreFloorRow = z.infer<typeof exploreFloorRowSchema>;

/** The input of the admin's save of a project's building description (ADR-237): the pasted text, checked on the server. */
export const saveProjectElevationSchema = z.object({
  projectId: z.uuid(),
  /** Generous, so a description that is too big is answered with the rules' own words, not a refusal of the input. */
  description: z
    .string()
    .min(1)
    .max(256 * 1024),
});
export type SaveProjectElevationInput = z.infer<typeof saveProjectElevationSchema>;

/** The input of the admin's undo and remove of a project's building description. */
export const projectElevationSchema = z.object({ projectId: z.uuid() });
export type ProjectElevationInput = z.infer<typeof projectElevationSchema>;

/** One project's building descriptions as `admin_project_elevation` and its two writers answer. */
export const projectElevationRowSchema = z.object({
  id: z.uuid(),
  slug: z.string().min(1),
  name: z.string().min(1),
  property_type: z.string().nullable(),
  tower_count: z.number().int().nullable(),
  floor_count: z.number().int().nullable(),
  elevation: z.unknown().transform((value) => value ?? null),
  elevation_previous: z.unknown().transform((value) => value ?? null),
});

/** The input of the floors read the page asks for when a visitor opens a project's floors. */
export const loadExploreFloorsSchema = z.object({ projectId: z.uuid() });
export type LoadExploreFloorsInput = z.infer<typeof loadExploreFloorsSchema>;
