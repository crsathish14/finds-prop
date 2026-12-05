import { ActionError } from "@/server/actions/normalise-error";
import { checkElevation } from "./schema";

/**
 * The rules of the admin's "3D building" box (ADR-237 part 2), apart from the code that reaches the database so they
 * can be tested with a stand-in. The real store (`service.ts`) acts as the signed-in admin through their own session.
 * The database holds the rules that must never be walked around (the admin only, the kind of project, G + N filled
 * in, an object of at most 16 KB, undo needs a previous one); this file checks the description with the full rules
 * first, and turns what the database answers into outcomes the box can show.
 *
 * Why outcomes and not errors: `defineAction` turns every thrown error into a bare code, so the plain-words problems
 * of `checkElevation` would be lost. A refusal the box explains (problems, the wrong kind, no G + N, nothing to undo)
 * is an answer; only the unexpected (not found, not allowed, the database failing) is thrown.
 */

/** The kinds of project that may have a description (D1). */
export const ELEVATION_KINDS: readonly string[] = ["apartment", "flat", "office"];

/** One project's descriptions, as the box shows them. The descriptions are the stored JSON, as stored. */
export interface ProjectElevationState {
  projectId: string;
  slug: string;
  name: string;
  propertyType: string | null;
  towerCount: number | null;
  /** The N of G + N; null when the project has none (saving is then refused, D2). */
  floorCount: number | null;
  elevation: unknown;
  previous: unknown;
}

/** Why the database or the rules refused a change the box can explain. */
export type ElevationRefusal = "wrong_kind" | "no_floors" | "nothing_to_undo";

export type ElevationOutcome =
  | { outcome: "done"; state: ProjectElevationState }
  | { outcome: "problems"; problems: string[] }
  | { outcome: "refused"; reason: ElevationRefusal };

/** Thrown by a store for a refusal the box can explain; the rules turn it into an outcome. */
export class ElevationRefused extends Error {
  readonly reason: ElevationRefusal;

  constructor(reason: ElevationRefusal) {
    super(`The change was refused: ${reason}`);
    this.name = "ElevationRefused";
    this.reason = reason;
  }
}

/** Calls made as the signed-in admin. Each throws through `mapElevationError`. */
export interface ProjectElevationStore {
  /** `admin_project_elevation`. */
  read(projectId: string): Promise<ProjectElevationState>;
  /** `admin_set_project_elevation`: saves the description, or removes it with null. */
  save(projectId: string, description: unknown): Promise<ProjectElevationState>;
  /** `admin_undo_project_elevation`. */
  undo(projectId: string): Promise<ProjectElevationState>;
}

/** What the database says when a call fails. */
export interface DatabaseFailure {
  code?: string | undefined;
  message?: string | undefined;
}

/** Turns what the database raises into a refusal the box explains, or one of the closed action errors. */
export function mapElevationError(failure: DatabaseFailure): ElevationRefused | ActionError {
  const { code, message } = failure;
  if (message === "project.elevation_kind") return new ElevationRefused("wrong_kind");
  if (message === "project.elevation_floors") return new ElevationRefused("no_floors");
  if (message === "project.elevation_no_previous") return new ElevationRefused("nothing_to_undo");
  if (message === "project.not_found" || code === "P0002") {
    return new ActionError("NOT_FOUND", "The project was not found");
  }
  if (message === "project.not_allowed" || code === "42501") {
    return new ActionError("FORBIDDEN", "You don't have permission to do that.");
  }
  if (message === "project.elevation_invalid" || code === "22023" || code === "23514") {
    return new ActionError("VALIDATION", "The description is not a JSON object of at most 16 KB");
  }
  return new ActionError("INTERNAL", "The building description could not be saved");
}

/** Runs a write and turns an explained refusal into its outcome. */
async function refusedOr(write: () => Promise<ProjectElevationState>): Promise<ElevationOutcome> {
  try {
    return { outcome: "done", state: await write() };
  } catch (error) {
    if (error instanceof ElevationRefused) return { outcome: "refused", reason: error.reason };
    throw error;
  }
}

/** Why the project cannot carry a description now, if it cannot. */
function refusalOf(state: ProjectElevationState): ElevationRefusal | null {
  if (state.propertyType === null || !ELEVATION_KINDS.includes(state.propertyType))
    return "wrong_kind";
  if (state.floorCount === null) return "no_floors";
  return null;
}

/**
 * Saves the pasted description: the project must be an apartment, a flat or an office with its G + N filled in, and
 * the text must pass every rule with those floors. What is stored is the pasted JSON itself.
 */
export async function saveElevation(
  store: ProjectElevationStore,
  input: { projectId: string; description: string },
): Promise<ElevationOutcome> {
  const state = await store.read(input.projectId);
  const refusal = refusalOf(state);
  if (refusal) return { outcome: "refused", reason: refusal };
  const check = checkElevation(input.description, { floors: state.floorCount });
  if (!check.ok) return { outcome: "problems", problems: check.problems };
  const stored = JSON.parse(input.description) as unknown;
  return refusedOr(() => store.save(input.projectId, stored));
}

/**
 * Brings the previous description back (the current one becomes the previous). It is checked again with today's
 * G + N first, so a project whose floors changed since is not given a building that no longer fits.
 */
export async function undoElevation(
  store: ProjectElevationStore,
  input: { projectId: string },
): Promise<ElevationOutcome> {
  const state = await store.read(input.projectId);
  if (state.previous === null) return { outcome: "refused", reason: "nothing_to_undo" };
  const refusal = refusalOf(state);
  if (refusal) return { outcome: "refused", reason: refusal };
  const check = checkElevation(state.previous, { floors: state.floorCount });
  if (!check.ok) return { outcome: "problems", problems: check.problems };
  return refusedOr(() => store.undo(input.projectId));
}

/** Removes the description; undo brings it back. Removing when there is none changes nothing. */
export function removeElevation(
  store: ProjectElevationStore,
  input: { projectId: string },
): Promise<ElevationOutcome> {
  return refusedOr(() => store.save(input.projectId, null));
}
