import { recordInterestInputSchema } from "./schemas";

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
