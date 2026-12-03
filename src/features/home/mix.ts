import type { ProjectListItem } from "@/features/projects";
import type { ListingRow } from "./schemas";

/** A project of a home row, with the time it was created (a project has no approval date), for putting it among the homes. */
export type HomeProject = { item: ProjectListItem; createdAt: number };

/** One card of a home row: a home or a project. */
export type HomeEntry =
  | { kind: "home"; home: ListingRow; at: number }
  | { kind: "project"; project: ProjectListItem; at: number };

/** The time a home was published, or 0 when it has none (it then sorts last). */
function publishedAt(home: ListingRow): number {
  const time = home.published_at ? Date.parse(home.published_at) : Number.NaN;
  return Number.isNaN(time) ? 0 : time;
}

/**
 * Puts the homes and the projects of one home row in one list, newest first, and keeps the first `count` (6 for Featured homes,
 * 8 for Newest). A home counts from its publish date and a project from the day it was created. When two are equally new, homes
 * come first and each kind keeps the order the database gave, so the row does not shuffle between visits.
 */
export function mixHomesAndProjects(
  homes: readonly ListingRow[],
  projects: readonly HomeProject[],
  count: number,
): HomeEntry[] {
  const entries: HomeEntry[] = [
    ...homes.map((home): HomeEntry => ({ kind: "home", home, at: publishedAt(home) })),
    ...projects.map((project): HomeEntry => ({
      kind: "project",
      project: project.item,
      at: project.createdAt,
    })),
  ];
  // Array.prototype.sort is stable, so equal times keep homes first and the database's order within each kind.
  return entries.sort((first, second) => second.at - first.at).slice(0, Math.max(count, 0));
}
