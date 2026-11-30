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

/** The admin's Send to builder (ADR-226): which customer, which home, and an optional note for the builder. */
export const shareInterestInputSchema = z.object({
  userId: z.uuid(),
  kind: z.enum(["home", "project"]),
  key: targetKey,
  note: z.string().trim().max(500).optional(),
});
export type ShareInterestInput = z.infer<typeof shareInterestInputSchema>;

/** The admin's Dismiss (to the Closed tab) and Restore. */
export const closeInterestInputSchema = z.object({
  userId: z.uuid(),
  kind: z.enum(["home", "project"]),
  key: targetKey,
  closed: z.boolean(),
});
export type CloseInterestInput = z.infer<typeof closeInterestInputSchema>;

/** The actions that earn points, as the admin's page names them (came back is added by the database). */
export const EARNED_ACTIONS = [
  "details",
  "page_view",
  "emi",
  "compare",
  "builder",
  "saved",
  "visit_days",
  "came_back",
] as const;
export type EarnedAction = (typeof EARNED_ACTIONS)[number];

/** One row of the admin's Buyer interest page: one customer and one home (ADR-226). */
export const buyerInterestRowSchema = z.object({
  user_id: z.string(),
  customer_name: z.string().nullable(),
  target_kind: z.enum(["home", "project"]),
  target_key: z.string(),
  target_name: z.string(),
  builder_id: z.string(),
  builder_name: z.string(),
  builder_kind: z.string(),
  points: z.number().int(),
  earned: z.record(z.string(), z.number()),
  opted_in: z.boolean(),
  shared_this_week: z.number().int(),
  call_back_at: z.string().nullable(),
  enquired_at: z.string().nullable(),
  shared_at: z.string().nullable(),
  closed_at: z.string().nullable(),
  last_at: z.string().nullable(),
});
export type BuyerInterestDbRow = z.infer<typeof buyerInterestRowSchema>;

/** What a share answered: sent, or why not (the database checked every rule). */
export const SHARE_OUTCOMES = [
  "shared",
  "already_shared",
  "enquired_directly",
  "no_consent",
  "week_limit",
  "no_name",
  "no_phone",
  "not_found",
] as const;
export type ShareOutcome = (typeof SHARE_OUTCOMES)[number];
