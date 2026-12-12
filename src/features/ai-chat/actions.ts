"use server";

import { logger } from "@/server/logger";
import { defineAction } from "@/server/actions/define-action";
import { ActionError } from "@/server/actions/normalise-error";
import { sendMetaConversion } from "@/server/meta-capi";
import { confirmProposalConfig, readChatCardsConfig } from "./action-config";
import { readChatCards } from "./chat-cards";
import { realSendDeps, sendConfirmedProposal } from "./confirm/send";

/** The card facts for the home and project references of one answer (a read; nothing is written). */
export const readChatCardsAction = defineAction({
  ...readChatCardsConfig,
  handler: async ({ input }) => {
    try {
      return await readChatCards(input.references);
    } catch (error) {
      // The browser shows the answer without cards, so the failure is only visible here. Counts and a name, never text.
      logger.warn("ai chat card read failed", {
        references: input.references.length,
        error: error instanceof Error ? error.name : "unknown",
      });
      throw error;
    }
  },
});

/**
 * The confirm card's Send button: checks the signed proposal for the signed-in customer and runs the existing
 * `sendEnquiry` or `submitProjectLead` (AI-P6-T02). It answers only that the request was received. When the visitor
 * accepted the cookie question, Meta's Conversions API gets the same `Lead` or `Schedule` the card sends, keyed by the
 * card's key like the browser's (ADR-245). The inner actions are called without the consent flag, so they send nothing.
 */
export const confirmChatProposal = defineAction({
  ...confirmProposalConfig,
  handler: async ({ input, session, requestId }) => {
    // defineAction has already refused a visitor with no verified phone; this keeps the type honest.
    if (!session) throw new ActionError("UNAUTHENTICATED", "Signing in is required.");
    return sendConfirmedProposal(
      {
        proposal: input.proposal,
        userId: session.userId,
        onSent: (kind) =>
          sendMetaConversion({
            consent: input.adsConsent,
            eventName: kind === "site_visit" ? "Schedule" : "Lead",
            eventId: input.idempotencyKey,
            contentType: kind === "enquiry" ? "property" : "project",
            requestId,
            route: "confirmChatProposal",
          }),
      },
      realSendDeps,
    );
  },
});
