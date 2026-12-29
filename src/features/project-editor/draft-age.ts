import { DRAFT_KEEP_MONTHS } from "./constants";

/** A draft with this many days or fewer left is drawn as a warning. */
export const DRAFT_SOON_DAYS = 14;

const DAY_MS = 86_400_000;

/**
 * Whole days a draft has left before the cleanup deletes it: `DRAFT_KEEP_MONTHS` months after it was last saved
 * (`delete_stale_project_drafts()`, ADR-252). Never below zero. Pure: the caller gives the clock.
 */
export function draftDaysLeft(updatedAt: string, now: number): number {
  const saved = new Date(updatedAt);
  if (Number.isNaN(saved.getTime())) return 0;
  const deadline = new Date(saved);
  deadline.setUTCMonth(deadline.getUTCMonth() + DRAFT_KEEP_MONTHS);
  return Math.max(0, Math.ceil((deadline.getTime() - now) / DAY_MS));
}
