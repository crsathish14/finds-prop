import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { unstable_rethrow } from "next/navigation";
import { ActionError } from "@/server/actions/normalise-error";
import { logger } from "@/server/logger";
import { createServerSupabase } from "@/server/supabase/server";
import type { Database, Json } from "@/types/database.types";
import { projectElevationRowSchema } from "../schemas";
import {
  mapElevationError,
  type DatabaseFailure,
  type ProjectElevationState,
  type ProjectElevationStore,
} from "./admin";

/**
 * A project's building descriptions reach the database here (ADR-237 part 2): as the signed-in admin through their
 * cookies, so the service role is not used. The three functions check for themselves that the caller is the super
 * admin, and no signed-in person has a grant on the two columns, so a call from anyone else is refused by the database
 * whatever the action did before. The audit entry is written by the database (`project.elevation_changed`).
 */

/** The state in the box's shape, from what a function answered. */
function stateOf(data: unknown, error: DatabaseFailure | null): ProjectElevationState {
  if (error) throw mapElevationError(error);
  const parsed = projectElevationRowSchema.safeParse(data);
  if (!parsed.success)
    throw new ActionError("INTERNAL", "The building description answer had the wrong shape");
  const row = parsed.data;
  return {
    projectId: row.id,
    slug: row.slug,
    name: row.name,
    propertyType: row.property_type,
    towerCount: row.tower_count,
    floorCount: row.floor_count,
    elevation: row.elevation,
    previous: row.elevation_previous,
  };
}

/** The store for any client that acts as the admin (the real one below; tests pass a stand-in client). */
export function projectElevationStore(supabase: SupabaseClient<Database>): ProjectElevationStore {
  return {
    async read(projectId) {
      const { data, error } = await supabase.rpc("admin_project_elevation", {
        p_project: projectId,
      });
      return stateOf(data, error);
    },
    async save(projectId, description) {
      const { data, error } = await supabase.rpc("admin_set_project_elevation", {
        p_project: projectId,
        // The pasted JSON, already checked; null removes it.
        p_description: description as Json,
      });
      return stateOf(data, error);
    },
    async undo(projectId) {
      const { data, error } = await supabase.rpc("admin_undo_project_elevation", {
        p_project: projectId,
      });
      return stateOf(data, error);
    },
  };
}

export async function createProjectElevationStore(): Promise<ProjectElevationStore> {
  return projectElevationStore(await createServerSupabase());
}

/**
 * The admin's read for the "3D building" box (plan PR 3): one project's description, the one before it, its kind,
 * towers and G + N. The page must already be the admin's (the database refuses anyone else). Null when the project is
 * not there or the read fails (logged by its code only), so the page shows the project without the box.
 */
export async function getProjectElevation(
  projectId: string,
): Promise<ProjectElevationState | null> {
  try {
    return await (await createProjectElevationStore()).read(projectId);
  } catch (error) {
    // The session read must not swallow Next.js's own signals (prerendering, redirects).
    unstable_rethrow(error);
    const code = error instanceof ActionError ? error.code : "INTERNAL";
    if (code !== "NOT_FOUND")
      logger.error("a project's building description could not be read", { errorCode: code });
    return null;
  }
}
