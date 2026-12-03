import { revealBuilderContactSchema } from "./schemas";

/**
 * How the reveal action runs, kept apart from the "use server" file so a test can build it. Showing a builder's phone
 * needs a signed-in visitor with a verified phone (the same rule as an enquiry and as an agent's number), and it is limited
 * to 30 a day per user, shared with the agents' numbers (`contact_reveal`), so the numbers cannot be collected in bulk. No
 * key and nothing is written: asking twice only shows the number twice.
 */
export const revealBuilderContactConfig = {
  name: "revealBuilderContact",
  input: revealBuilderContactSchema,
  auth: "verified-phone" as const,
  rateLimit: { scope: "contact_reveal" as const },
};
