"use server";

import { defineAction } from "@/server/actions/define-action";
import { ActionError } from "@/server/actions/normalise-error";
import {
  deleteAiProblemConfig,
  reviewAiProblemConfig,
  setBuilderAiBlockConfig,
} from "./action-config";
import { deleteProblem, reviewProblem, setBlock } from "./service";

/** Saves the admin's note on a report and marks it resolved or open again. */
export const reviewAiProblem = defineAction({
  ...reviewAiProblemConfig,
  handler: async ({ input, session, log }) => {
    if (!session) throw new ActionError("UNAUTHENTICATED", "Signing in is required.");
    const done = await reviewProblem(input);
    log.info("ai problem report reviewed", { reportId: done.id, resolved: input.resolved });
    return done;
  },
});

/** Deletes one report at once. */
export const deleteAiProblem = defineAction({
  ...deleteAiProblemConfig,
  handler: async ({ input, session, log }) => {
    if (!session) throw new ActionError("UNAUTHENTICATED", "Signing in is required.");
    const done = await deleteProblem(input);
    log.info("ai problem report deleted", { reportId: done.id });
    return done;
  },
});

/** Stops the builder AI for one builder, or lets it back. The steps keep working for them. */
export const setBuilderAiBlock = defineAction({
  ...setBuilderAiBlockConfig,
  handler: async ({ input, session, log }) => {
    if (!session) throw new ActionError("UNAUTHENTICATED", "Signing in is required.");
    const done = await setBlock(input);
    log.info("builder ai block changed", { builderId: done.builderId, blocked: input.blocked });
    return done;
  },
});
