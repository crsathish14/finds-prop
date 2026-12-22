import { createBrowserSupabase } from "@/server/supabase/browser";
import { AI_UPLOAD_BUCKET } from "./ai-fill-pdf";

/**
 * What the start screen needs from the temporary upload bucket (ADR-258): send one PDF to the person's own folder, and
 * take it away if the fill-in could not start. A small interface, so a test gives the screen its own and the screen
 * never holds the Supabase client itself. The server deletes the file after the fill-in; the hourly sweep removes any
 * left after a day.
 */
export interface AiUploadStorage {
  /** Sends the file to `path` (`<user id>/<file id>.pdf`); true when the bucket kept it. */
  upload(path: string, file: File): Promise<boolean>;
  /** Takes the file away. Never throws: a file that cannot be removed is left to the sweep. */
  remove(path: string): Promise<void>;
}

/** The real one: the signed-in person's own session and the publishable key (never the service role). */
export function createAiUploadStorage(): AiUploadStorage {
  const bucket = () => createBrowserSupabase().storage.from(AI_UPLOAD_BUCKET);
  return {
    async upload(path, file) {
      try {
        const { error } = await bucket().upload(path, file, {
          contentType: "application/pdf",
          upsert: false,
        });
        return error === null;
      } catch {
        return false;
      }
    },
    async remove(path) {
      try {
        await bucket().remove([path]);
      } catch {
        // Left in the bucket; the sweep removes it after a day.
      }
    },
  };
}
