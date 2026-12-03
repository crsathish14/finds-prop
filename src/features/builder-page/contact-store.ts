import "server-only";
import { createServerSupabase } from "@/server/supabase/server";
import type { BuilderContactStore } from "./contact-service";

/** Reads the phone as the signed-in caller, so the database function sees their own session (R-BE-07: no service role). */
export function createBuilderContactStore(): BuilderContactStore {
  return {
    async readPhone(builderId) {
      const client = await createServerSupabase();
      const { data, error } = await client.rpc("builder_contact", { p_id: builderId });
      if (error) return { phone: null, errorCode: error.code };
      return { phone: typeof data === "string" && data.length > 0 ? data : null };
    },
  };
}
