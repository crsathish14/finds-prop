import { z } from "zod";
import { ADMIN_NOTE_MAX, PROBLEM_STATES, USAGE_WINDOWS } from "./constants";

/** What the two admin screens send and read. Nothing here says who is asking: the session does. */
const id = z.uuid({ error: "validation.invalid" }).transform((value) => value.toLowerCase());

/** A note and the state of one report. An empty note clears the note. */
export const reviewProblemSchema = z.object({
  id,
  note: z
    .string({ error: "validation.invalid" })
    .trim()
    .max(ADMIN_NOTE_MAX, { error: "validation.tooLong" }),
  resolved: z.boolean({ error: "validation.invalid" }),
});
export type ReviewProblemInput = z.infer<typeof reviewProblemSchema>;

export const deleteProblemSchema = z.object({ id });
export type DeleteProblemInput = z.infer<typeof deleteProblemSchema>;

/** Stops or lets back the builder AI for one builder. */
export const blockBuilderSchema = z.object({
  builderId: id,
  blocked: z.boolean({ error: "validation.invalid" }),
});
export type BlockBuilderInput = z.infer<typeof blockBuilderSchema>;

const first = (typed: unknown): unknown => (Array.isArray(typed) ? typed[0] : typed);

/** The problems screen's address (`?state=all`). A value that is not valid is dropped. */
export const problemFilterSchema = z.object({
  state: z.preprocess(first, z.enum(PROBLEM_STATES).catch("open")),
});
export type ProblemFilters = z.infer<typeof problemFilterSchema>;

/** The usage screen's address (`?hours=168`). A value that is not valid is dropped. */
export const usageFilterSchema = z.object({
  hours: z.preprocess(
    (typed) => Number(first(typed)),
    z
      .number()
      .refine((hours): hours is (typeof USAGE_WINDOWS)[number] =>
        (USAGE_WINDOWS as readonly number[]).includes(hours),
      )
      .catch(USAGE_WINDOWS[0]),
  ),
});
export type UsageFilters = z.infer<typeof usageFilterSchema>;
