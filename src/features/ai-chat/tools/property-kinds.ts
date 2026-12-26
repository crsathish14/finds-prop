import { z } from "zod";
import { PROPERTY_TYPES, type PropertyType } from "@/config/search-options";
import { projectIsKind, type ProjectKind } from "@/lib/project-kind";

export { projectIsKind, type ProjectKind };

/**
 * The kinds of property one search reads (ADR-246, amends ADR-215): one to three of the site's kinds, or null for any.
 * The model decides which kinds are close enough to search together (owner, 13 Dec 2026: a villa or a house, a plot or
 * land); the code only matches the words. A home has one kind, so the homes of several kinds are read one kind at a
 * time and merged; a builder's project is matched on the words its builder chose (`kindFits`).
 */

/** The most kinds one search reads: the home search runs one read per kind, together. */
export const PROPERTY_KINDS_MAX = 3;

/** The `propertyTypes` input of the two search tools. The limit is a check, as the portable schema has no length keyword. */
export const propertyTypesInput = (what: string) =>
  z
    .array(z.enum(PROPERTY_TYPES))
    .nullable()
    .refine((value) => value === null || (value.length >= 1 && value.length <= PROPERTY_KINDS_MAX))
    .describe(
      `The kinds of property, 1 to 3, or null for any. Usually the one kind asked for; close kinds together only when the customer's words allow it. ${what}`,
    );

/** The kinds asked for, each once in the order given, or null for any (an empty list is any too). */
export function kindsOf(list: readonly PropertyType[] | null): readonly PropertyType[] | null {
  if (list === null || list.length === 0) return null;
  return [...new Set(list)];
}

/**
 * Whether a project fits the kinds of a home search: any of them. A home search with no kind lists residential projects
 * only (ADR-215), so a list of homes is never filled with offices.
 */
export function kindFits(
  project: ProjectKind | undefined,
  kinds: readonly PropertyType[] | null,
): boolean {
  if (kinds === null) return (project?.projectType ?? "residential") === "residential";
  return kinds.some((kind) => projectIsKind(project, kind));
}
