import { tagsAfterProjectChange } from "@/lib/cache-tags";
import type { ElevationOutcome } from "./elevation/admin";
import {
  loadExploreFloorsSchema,
  projectElevationSchema,
  saveProjectElevationSchema,
} from "./schemas";

/**
 * How the floors read runs, kept apart from the "use server" file so a test can build it. Anyone may ask: the floors
 * of a live project are open to guests (ADR-233, `explore_floors` is granted to anon), carry no price and no personal
 * data, and the answer is read through the cached public read, so asking again costs nothing. Nothing is written.
 */
export const loadExploreFloorsConfig = {
  name: "loadExploreFloors",
  input: loadExploreFloorsSchema,
  auth: "none" as const,
};

/** Cache tags after a change of a project's building description: the 3D readers' cached builder world and the page. */
function tagsAfterElevation(result: ElevationOutcome): readonly string[] {
  return result.outcome === "done" ? tagsAfterProjectChange(result.state.slug) : [];
}

/**
 * How the admin's "3D building" box saves, undoes and removes a project's building description (ADR-237 part 2), kept
 * apart from the "use server" file so a test can build them. Only a super admin may call them (D4), limited with the
 * admin's other edits (`admin_edit`, 600 an hour). No idempotency key: saving the same description again, or removing
 * when there is none, changes nothing in the database, and an undo twice swaps back. A change shows on /explore and
 * the project page's turntable, so the projects' tags and that project's page are refreshed. The change is recorded
 * by the database (`project.elevation_changed`, with the admin as the actor), so there is no `audit` entry here.
 */
export const saveProjectElevationConfig = {
  name: "saveProjectElevation",
  input: saveProjectElevationSchema,
  auth: { role: "super_admin" as const },
  rateLimit: { scope: "admin_edit" as const },
  invalidate: tagsAfterElevation,
};

export const undoProjectElevationConfig = {
  name: "undoProjectElevation",
  input: projectElevationSchema,
  auth: { role: "super_admin" as const },
  rateLimit: { scope: "admin_edit" as const },
  invalidate: tagsAfterElevation,
};

export const removeProjectElevationConfig = {
  name: "removeProjectElevation",
  input: projectElevationSchema,
  auth: { role: "super_admin" as const },
  rateLimit: { scope: "admin_edit" as const },
  invalidate: tagsAfterElevation,
};
