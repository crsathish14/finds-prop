import { z } from "zod";

/**
 * One builder as `public_builders()` returns it, checked as it comes in. A row that does not fit is skipped (and counted
 * in the log), so one odd row never takes the page down. The phone and the email are not part of it.
 */
export const builderRowSchema = z.object({
  id: z.uuid(),
  name: z.string().trim().min(1),
  tagline: z.string().nullable().catch(null),
  description: z.string().nullable().catch(null),
  logo_path: z.string().nullable().catch(null),
  logo_url: z.string().nullable().catch(null),
  website: z.string().nullable().catch(null),
  established_year: z.number().int().nullable().catch(null),
  projects_delivered: z.number().int().nonnegative().nullable().catch(null),
  listing_count: z.number().int().nonnegative().catch(0),
  localities: z.array(z.string().min(1)).catch([]),
});

export type BuilderRow = z.infer<typeof builderRowSchema>;

/** A builder as the cached read gives it: the row, and the whole years in business worked out when it was read. */
export type BuilderView = BuilderRow & { years: number | null };

/** The input of the reveal action: the builder's id, a UUID, and nothing else (the caller is the session). */
export const revealBuilderContactSchema = z.object({ builderId: z.uuid() });

export type RevealBuilderContactInput = z.infer<typeof revealBuilderContactSchema>;
