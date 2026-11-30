import { z } from "zod";
import { isShortId } from "@/lib/short-id";

/** A project's slug: lower-case words joined by dashes (the same shape the project pages use). */
const PROJECT_SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/**
 * What the website records for buyer interest (ADR-226): a home's page or a project's page was opened, or a home was on
 * the compare page. One schema for the client and the server; the account comes from the session, never from here.
 */
export const recordInterestInputSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("home"),
    key: z.string().refine(isShortId, "validation.invalid"),
    action: z.enum(["page_view", "compare"]),
  }),
  z.object({
    kind: z.literal("project"),
    key: z.string().min(2).max(80).regex(PROJECT_SLUG, "validation.invalid"),
    action: z.literal("page_view"),
  }),
]);

export type RecordInterestInput = z.infer<typeof recordInterestInputSchema>;

/** Asking for the notice: the chat's signed state kept in this tab, if any (the server checks its signature). */
export const nextNoticeInputSchema = z.object({
  chatState: z.string().max(32_000).nullable(),
});
export type NextNoticeInput = z.infer<typeof nextNoticeInputSchema>;

/** A home's public id or a project's slug, as the notice names it. */
const targetKey = z
  .string()
  .min(1)
  .max(160)
  .regex(/^[a-z0-9-]+$/, "validation.invalid");

/** The customer's answer to the notice: Call back, Not now, or the close button. */
export const noticeAnswerInputSchema = z.object({
  kind: z.enum(["home", "project"]),
  key: targetKey,
  answer: z.enum(["call_back", "not_now", "close"]),
});
export type NoticeAnswerInput = z.infer<typeof noticeAnswerInputSchema>;

/** The setting "Let builders and agents contact me". */
export const builderContactInputSchema = z.object({ on: z.boolean() });
export type BuilderContactInput = z.infer<typeof builderContactInputSchema>;

/** The notice to show: which home, its name, and who posted it (builder or agent). */
export const interestNoticeSchema = z.object({
  kind: z.enum(["home", "project"]),
  key: targetKey,
  name: z.string().max(200),
  poster: z.enum(["builder", "agent"]),
});
export type InterestNotice = z.infer<typeof interestNoticeSchema>;
