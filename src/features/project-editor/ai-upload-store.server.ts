import "server-only";
import { getSessionView } from "@/server/auth/get-session-view";
import { createServerSupabase } from "@/server/supabase/server";
import { AI_UPLOAD_BUCKET } from "./ai-fill-pdf";
import { realFillDeps, type PdfFillDeps } from "./ai-fill-service";

/**
 * The real storage side of the brochure fill-in (ADR-258): the signed-in person's own session reads and deletes the
 * file in their own folder of the private bucket. The bucket's policies allow nothing else (not the super admin on
 * another person's folder), so a path that is not theirs finds nothing. The service role is not used.
 */
export function createPdfFillDeps(): PdfFillDeps {
  return {
    ...realFillDeps,
    async readUpload(path) {
      const client = await createServerSupabase();
      const { data, error } = await client.storage.from(AI_UPLOAD_BUCKET).download(path);
      if (error || !data) return null;
      return new Uint8Array(await data.arrayBuffer());
    },
    async removeUpload(path) {
      const client = await createServerSupabase();
      const { error } = await client.storage.from(AI_UPLOAD_BUCKET).remove([path]);
      if (error) throw new Error("the temporary upload could not be removed");
    },
  };
}

/** The folder the signed-in person uploads to: their own id. Null when nobody is signed in. */
export async function readAiUploadFolder(): Promise<string | null> {
  return (await getSessionView())?.userId ?? null;
}
