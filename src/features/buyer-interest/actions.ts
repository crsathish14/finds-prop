"use server";

import { readChatState } from "@/features/ai-chat";
import { defineAction } from "@/server/actions/define-action";
import { ActionError } from "@/server/actions/normalise-error";
import { writeBuyerInterest } from "@/server/audit/buyer-interest";
import { env } from "@/server/env";
import {
  answerInterestNoticeConfig,
  closeInterestConfig,
  nextInterestNoticeConfig,
  recordInterestConfig,
  setBuilderContactConfig,
  shareInterestConfig,
} from "./action-config";
import { adminInterestStore, closeInterest, shareInterest } from "./admin";
import { answerNotice, nextNotice, recordSiteInterest, setBuilderContact } from "./service";
import { noticeStore } from "./store";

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

/**
 * The call-back notice to show the signed-in customer now, or none (ADR-226). The chat's state from this tab is
 * believed only when its signature checks out; the homes it offered are skipped. The database applies every other
 * rule and records that the notice was shown.
 */
export const nextInterestNoticeAction = defineAction({
  ...nextInterestNoticeConfig,
  handler: async ({ input }) => {
    const offered = readChatState(input.chatState)?.offered ?? [];
    return { notice: await nextNotice(env.FLAG_BUYER_INTEREST, await noticeStore(), offered) };
  },
});

/** Keeps the customer's answer to the notice: Call back, Not now or the close button (ADR-226). */
export const answerInterestNoticeAction = defineAction({
  ...answerInterestNoticeConfig,
  handler: async ({ input }) => answerNotice(env.FLAG_BUYER_INTEREST, await noticeStore(), input),
});

/** Turns the signed-in customer's "Let builders and agents contact me" on or off (ADR-226). */
export const setBuilderContactAction = defineAction({
  ...setBuilderContactConfig,
  handler: async ({ input }) =>
    setBuilderContact(env.FLAG_BUYER_INTEREST, await noticeStore(), input.on),
});

/**
 * The admin's Send to builder (ADR-226): only with the setting on. The database checks the opt-in or call back, one
 * send per home, three builders a week and a recent direct enquiry, makes the "Referred by findsprop" lead and audits
 * it; a refusal comes back as its reason.
 */
export const shareInterestAction = defineAction({
  ...shareInterestConfig,
  handler: async ({ input }) => {
    if (!env.FLAG_BUYER_INTEREST)
      throw new ActionError("NOT_FOUND", "Buyer interest is switched off");
    return shareInterest(await adminInterestStore(), input);
  },
});

/** The admin's Dismiss (to the Closed tab) and Restore (ADR-226); nothing is deleted. */
export const closeInterestAction = defineAction({
  ...closeInterestConfig,
  handler: async ({ input }) => {
    if (!env.FLAG_BUYER_INTEREST)
      throw new ActionError("NOT_FOUND", "Buyer interest is switched off");
    return closeInterest(await adminInterestStore(), input);
  },
});
