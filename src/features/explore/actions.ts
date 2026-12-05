"use server";

import { defineAction } from "@/server/actions/define-action";
import {
  loadExploreFloorsConfig,
  removeProjectElevationConfig,
  saveProjectElevationConfig,
  undoProjectElevationConfig,
} from "./action-config";
import { removeElevation, saveElevation, undoElevation } from "./elevation/admin";
import { createProjectElevationStore } from "./elevation/service";
import { getExploreFloors } from "./queries";

/**
 * The floors of one live project, asked for by the 3D view when a visitor opens a tower (ADR-235): per floor how many
 * flats are free, on hold or sold, with their BHK, sizes and facings. No prices.
 */
export const loadExploreFloors = defineAction({
  ...loadExploreFloorsConfig,
  handler: async ({ input }) => ({ floors: await getExploreFloors(input.projectId) }),
});

/**
 * Saves a project's building description from the admin's "3D building" box (ADR-237 part 2), as the signed-in super
 * admin. The pasted text is checked with the description rules and the project's G + N first. Answers an outcome:
 * `done` with the project's descriptions now, `problems` with the rules' own sentences, or `refused` with why (the
 * wrong kind of project, no G + N). Not found, not allowed and failures are the usual error codes.
 */
export const saveProjectElevation = defineAction({
  ...saveProjectElevationConfig,
  handler: async ({ input, log }) => {
    const result = await saveElevation(await createProjectElevationStore(), input);
    log.info("project building description saved", {
      projectId: input.projectId,
      outcome: result.outcome,
    });
    return result;
  },
});

/** Brings back the previous building description (the current one becomes the previous). Same outcomes as the save. */
export const undoProjectElevation = defineAction({
  ...undoProjectElevationConfig,
  handler: async ({ input, log }) => {
    const result = await undoElevation(await createProjectElevationStore(), input);
    log.info("project building description undone", {
      projectId: input.projectId,
      outcome: result.outcome,
    });
    return result;
  },
});

/** Removes the building description (undo brings it back); the project falls back to its guessed tower. */
export const removeProjectElevation = defineAction({
  ...removeProjectElevationConfig,
  handler: async ({ input, log }) => {
    const result = await removeElevation(await createProjectElevationStore(), input);
    log.info("project building description removed", {
      projectId: input.projectId,
      outcome: result.outcome,
    });
    return result;
  },
});
