"use server";

import { defineAction } from "@/server/actions/define-action";
import { ActionError } from "@/server/actions/normalise-error";
import { writeBuyerInterest } from "@/server/audit/buyer-interest";
import { env } from "@/server/env";
import { recordInterestConfig } from "./action-config";
import { recordSiteInterest } from "./service";

/**
 * Records that the signed-in customer opened a home's or a project's page, or had a home on the compare page (ADR-226).
 * It answers only whether it recorded; a failure to write is logged and never shown to the reader.
 */
export const recordInterestAction = defineAction({
  ...recordInterestConfig,
  handler: async ({ input, session, requestId }) => {
    if (session === null) throw new ActionError("UNAUTHENTICATED", "Not signed in");
    return recordSiteInterest(
      { enabled: env.FLAG_BUYER_INTEREST, write: writeBuyerInterest },
      session.userId,
      input,
      requestId,
    );
  },
});
