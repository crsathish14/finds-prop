"use server";

import { readChatState } from "@/features/ai-chat";
import { defineAction } from "@/server/actions/define-action";
import { ActionError } from "@/server/actions/normalise-error";
import { writeBuyerInterest } from "@/server/audit/buyer-interest";
import { env } from "@/server/env";
import {
  answerInterestNoticeConfig,
  nextInterestNoticeConfig,
  recordInterestConfig,
  setBuilderContactConfig,
} from "./action-config";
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
