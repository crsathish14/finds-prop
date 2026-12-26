import type { PropertyType } from "@/config/search-options";

/**
 * The words a builder may have chosen for the kind a customer searched (ADR-246): a "flat" is an apartment and "vacant
 * land" a plot, whatever kind of project holds them; an office or a co-working space is commercial. Each other kind is a
 * residential project of the same word, as before. A house has no project kind: a villa project is reached only when the
 * model also searches for villas.
 */
const SAME_KIND_WORDS: Readonly<Record<PropertyType, readonly string[]>> = {
  apartment: ["flat"],
  villa: [],
  house: [],
  plot: ["vacant_land"],
  commercial: ["office", "co_working"],
};

/** What the project extras read says a project is. */
export interface ProjectKind {
  readonly projectType: string | null;
  readonly propertyType: string | null;
}

/** Whether a project is of one kind a customer searched. A project whose kind could not be read is residential. */
export function projectIsKind(project: ProjectKind | undefined, kind: PropertyType): boolean {
  const projectType = project?.projectType ?? "residential";
  const propertyType = project?.propertyType ?? null;
  if (propertyType !== null && SAME_KIND_WORDS[kind].includes(propertyType)) return true;
  if (kind === "commercial") return projectType === "commercial";
  if (kind === "house") return false;
  return projectType === "residential" && propertyType === kind;
}
