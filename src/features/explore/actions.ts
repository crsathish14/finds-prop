"use server";

import { defineAction } from "@/server/actions/define-action";
import { loadExploreFloorsConfig } from "./action-config";
import { getExploreFloors } from "./queries";

/**
 * The floors of one live project, asked for by the 3D view when a visitor opens a tower (ADR-235): per floor how many
 * flats are free, on hold or sold, with their BHK, sizes and facings. No prices.
 */
export const loadExploreFloors = defineAction({
  ...loadExploreFloorsConfig,
  handler: async ({ input }) => ({ floors: await getExploreFloors(input.projectId) }),
});
