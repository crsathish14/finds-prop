import { ActionError } from "@/server/actions/normalise-error";

/** What the rules need of the database: the builder's phone for the signed-in caller (the function checks the caller itself). */
export interface BuilderContactStore {
  readPhone(builderId: string): Promise<{ phone: string | null; errorCode?: string | undefined }>;
}

/**
 * Shows a builder's phone to the caller. The database function refuses a caller without a verified phone (42501) and
 * answers nothing for an id that is no active builder; both end here as the closed error codes, never as text. A number the
 * builder never gave is "not found", so the button can say there is none to show.
 */
export async function revealBuilderPhone(
  store: BuilderContactStore,
  builderId: string,
): Promise<{ phone: string }> {
  const { phone, errorCode } = await store.readPhone(builderId);
  if (errorCode === "42501") throw new ActionError("FORBIDDEN", "A verified phone is required.");
  if (errorCode) throw new ActionError("INTERNAL", "The builder's contact could not be read.");
  if (!phone) throw new ActionError("NOT_FOUND", "The builder has no number to show.");
  return { phone };
}
