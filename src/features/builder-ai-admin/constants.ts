/** Where the two admin screens are. */
export const ADMIN_AI_PROBLEMS_PATH = "/admin/ai-problems";
export const ADMIN_AI_USAGE_PATH = "/admin/ai-usage";

/** The windows of the usage screen, in hours: a day, a week, a month. */
export const USAGE_WINDOWS = [24, 168, 720] as const;
export type UsageWindow = (typeof USAGE_WINDOWS)[number];

/** More than this many calls in one hour is flagged on the usage screen (the plan's example threshold). */
export const BUSY_HOUR_ALERT = 30;

/** The longest note the admin may leave on a report. */
export const ADMIN_NOTE_MAX = 1000;

/** Which reports the problems screen lists: those still open, or all of them. */
export const PROBLEM_STATES = ["open", "all"] as const;
export type ProblemState = (typeof PROBLEM_STATES)[number];
