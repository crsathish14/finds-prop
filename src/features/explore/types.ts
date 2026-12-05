/**
 * The shapes the 3D explore view works with (ADR-233, ADR-234). Pure data: no three.js here.
 * The data layer turns the database readers' rows into these; the building plan turns these into plans the drawing
 * kits draw.
 */

import type { ElevationDescription } from "./elevation/schema";

/** What is sold or let, as `projects.property_type` holds it. */
export type ExplorePropertyType =
  "apartment" | "villa" | "plot" | "vacant_land" | "flat" | "office" | "co_working";

/** Where the building work stands. */
export type ExploreStatus = "new_launch" | "under_construction" | "ready_to_move";

/** One live project as the scene needs it (the fields of `explore_city` and `explore_builder`). */
export type ExploreProject = {
  id: string;
  slug: string;
  name: string;
  builderId: string;
  builderName: string;
  propertyType: ExplorePropertyType | null;
  status: ExploreStatus | null;
  locality: string;
  city: string;
  /** Null when the project has no map point: it is left out of the 3D city. */
  latitude: number | null;
  longitude: number | null;
  totalUnits: number | null;
  landAreaAcres: number | null;
  towerCount: number | null;
  floorCount: number | null;
  /** yyyy-mm-dd, or null */
  possessionDate: string | null;
  coverPath: string | null;
  featured: boolean;
  sponsored: boolean;
  /**
   * The project's own amenities list, free text as the builder typed it ("Swimming Pool", "Gym"). The scene draws the
   * ones it knows (plan/amenities.ts) and skips the rest. A guest's made-up city carries made-up ones only.
   */
  amenities: string[];
  /**
   * The project's building description (ADR-237), checked by elevation/schema.ts: its real building drawn from the
   * shared parts. Only apartments, flats and offices use it; without one the tower is guessed as before. The readers
   * carry `projects.elevation` (admin-only writes, ADR-237 part 2); a stored one that fails the rules arrives as null.
   */
  elevation?: ElevationDescription | null;
};

/** One floor of a project, as `explore_floors` gives it. No prices. */
export type ExploreFloor = {
  floor: number;
  available: number;
  hold: number;
  sold: number;
  bhk: number[];
  areaMinSqft: number | null;
  areaMaxSqft: number | null;
  facings: string[];
};

/** The cities the 3D view knows how to draw the ground of. */
export type ExploreCityKey = "chennai" | "madurai";
