import {
  builderContactInputSchema,
  closeInterestInputSchema,
  nextNoticeInputSchema,
  noticeAnswerInputSchema,
  recordInterestInputSchema,
  shareInterestInputSchema,
} from "./schemas";

/**
 * How the website's buyer interest action runs (ADR-226), kept apart from the "use server" file so a test can build it.
 * Only a signed-in customer has points, so a visitor is refused before anything happens; the page then simply draws
 * nothing. It shares the project page's event limit (30 a minute per visitor), which a reader never reaches.
 */
export const recordInterestConfig = {
  name: "recordInterest",
  input: recordInterestInputSchema,
  auth: "user" as const,
  rateLimit: { scope: "project_event" as const },
};

/**
 * The notice (ADR-226): asking for it, and answering it. A signed-in customer only; asking shares the event limit, and
 * answering has its own small limit. The database keeps every rule (one a day, the pauses).
 */
export const nextInterestNoticeConfig = {
  name: "nextInterestNotice",
  input: nextNoticeInputSchema,
  auth: "user" as const,
  rateLimit: { scope: "project_event" as const },
};

export const answerInterestNoticeConfig = {
  name: "answerInterestNotice",
  input: noticeAnswerInputSchema,
  auth: "user" as const,
  rateLimit: { scope: "project_event" as const },
};

/** The customer's own setting "Let builders and agents contact me"; the database writes the audit entry. */
export const setBuilderContactConfig = {
  name: "setBuilderContact",
  input: builderContactInputSchema,
  auth: "user" as const,
};

/** The admin's Send to builder and Dismiss / Restore (ADR-226): the reserved admin only; the database checks again. */
export const shareInterestConfig = {
  name: "shareInterest",
  input: shareInterestInputSchema,
  auth: { role: "super_admin" as const },
};

export const closeInterestConfig = {
  name: "closeInterest",
  input: closeInterestInputSchema,
  auth: { role: "super_admin" as const },
};
