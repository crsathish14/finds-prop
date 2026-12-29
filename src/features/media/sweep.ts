import { createHash, timingSafeEqual } from "node:crypto";
import { SWEEP_AFTER_HOURS, SWEEP_BATCH } from "./constants";

/**
 * The hourly sweep of photo files nobody claimed (S6-T01, ADR-015 step 4). A file lands in the bucket
 * before the server has looked at it, so a file with no `listing_media` row for 24 hours is one of: an
 * upload the browser never finished, a photo the owner removed, or a listing that was deleted. The
 * database lists them (`orphan_listing_photos`), this deletes them through the storage service.
 *
 * It also removes the picture files of blog articles that no longer exist (ADR-146): the nightly retention job purges
 * an article that has been in Trash for 30 days, and the database lists the files left under `blog/<article id>/`
 * (`orphan_blog_files`).
 *
 * And it removes the files of projects that no longer exist (ADR-254): a deleted or expired draft, or a project the
 * admin deleted, leaves its `project-media/<project id>/` folder behind (`orphan_project_files`).
 *
 * And it removes the temporary brochure PDFs of the AI fill-in that the server did not delete itself (ADR-258): a failed
 * call or a closed tab leaves one in the private `builder-ai-uploads` bucket (`orphan_ai_upload_files`).
 *
 * Who may call it: the scheduled job in the database sends the token stored in `internal_cron_tokens`
 * (`media_sweep`) in the `x-cron-token` header. Anything else is refused.
 */
export interface SweepStore {
  /** The token the job must send, or null when none is set (then nobody is let in). */
  readToken(): Promise<string | null>;
  listOrphans(olderThanHours: number, limit: number): Promise<string[]>;
  removeObjects(paths: string[]): Promise<void>;
  /** Files of the blog bucket whose article no longer exists, older than the given hours. */
  listOrphanBlogFiles(olderThanHours: number, limit: number): Promise<string[]>;
  removeBlogFiles(paths: string[]): Promise<void>;
  /** Files of the project bucket whose project no longer exists, older than the given hours. */
  listOrphanProjectFiles(olderThanHours: number, limit: number): Promise<string[]>;
  removeProjectFiles(paths: string[]): Promise<void>;
  /** Temporary brochure files of the AI fill-in left behind, older than the given hours. */
  listOrphanAiUploads(olderThanHours: number, limit: number): Promise<string[]>;
  removeAiUploads(paths: string[]): Promise<void>;
}

/** Compares two secrets without leaking, through the length or the first difference, how close a guess was. */
export function sameSecret(provided: string, expected: string): boolean {
  const left = createHash("sha256").update(provided).digest();
  const right = createHash("sha256").update(expected).digest();
  return timingSafeEqual(left, right);
}

export type SweepResult =
  | { allowed: false }
  | {
      allowed: true;
      removed: number;
      blogFilesRemoved: number;
      projectFilesRemoved: number;
      aiUploadsRemoved: number;
    };

export async function sweepOrphanPhotos(
  store: SweepStore,
  providedToken: string | null,
): Promise<SweepResult> {
  const expected = await store.readToken();
  if (!expected || !providedToken || !sameSecret(providedToken, expected)) {
    return { allowed: false };
  }
  const orphans = await store.listOrphans(SWEEP_AFTER_HOURS, SWEEP_BATCH);
  if (orphans.length > 0) await store.removeObjects(orphans);
  // The photos are done first: a failure to list or remove the blog files never undoes them.
  const blogFiles = await store.listOrphanBlogFiles(SWEEP_AFTER_HOURS, SWEEP_BATCH);
  if (blogFiles.length > 0) await store.removeBlogFiles(blogFiles);
  const projectFiles = await store.listOrphanProjectFiles(SWEEP_AFTER_HOURS, SWEEP_BATCH);
  if (projectFiles.length > 0) await store.removeProjectFiles(projectFiles);
  const aiUploads = await store.listOrphanAiUploads(SWEEP_AFTER_HOURS, SWEEP_BATCH);
  if (aiUploads.length > 0) await store.removeAiUploads(aiUploads);
  return {
    allowed: true,
    removed: orphans.length,
    blogFilesRemoved: blogFiles.length,
    projectFilesRemoved: projectFiles.length,
    aiUploadsRemoved: aiUploads.length,
  };
}
