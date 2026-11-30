import { z } from "zod";
import { isProjectSlug } from "@/features/projects";
import { isShortId } from "@/lib/short-id";

/** The public id of a home (its short id, as in the address). One schema for the client and the server. */
export const savedHomeInputSchema = z.object({
  shortId: z.string().refine(isShortId, "validation.invalid"),
});

export type SavedHomeInput = z.infer<typeof savedHomeInputSchema>;

/** The public id of a project (its slug, as in the address; ADR-227). */
export const savedProjectInputSchema = z.object({
  // Called through a wrapper, so a page test that mocks the projects feature can still load this file.
  slug: z.string().refine((text) => isProjectSlug(text), "validation.invalid"),
});

export type SavedProjectInput = z.infer<typeof savedProjectInputSchema>;

/** Reading the visitor's saved homes takes no input. */
export const readSavedInputSchema = z.object({});

export type ReadSavedInput = z.infer<typeof readSavedInputSchema>;
