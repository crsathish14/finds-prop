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
