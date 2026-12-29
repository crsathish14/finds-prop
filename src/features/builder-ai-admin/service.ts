import "server-only";
import { ActionError } from "@/server/actions/normalise-error";
import { createServerSupabase } from "@/server/supabase/server";
import type { BlockBuilderInput, DeleteProblemInput, ReviewProblemInput } from "./schemas";

/**
 * The super admin's writes on the AI screens. Each is one database function that checks the caller itself (a builder or
 * a customer who calls it is refused), writes the audit entry (ids only, never text) and does the one change.
 */
function failed(error: { code?: string; message?: string }): never {
  if (error.code === "P0002") throw new ActionError("NOT_FOUND", "Not found");
  if (error.code === "42501") throw new ActionError("FORBIDDEN", "Not allowed");
  if (error.code === "22023") throw new ActionError("VALIDATION", "Not accepted");
  throw new Error("the AI screen change could not be saved");
}

export async function reviewProblem(input: ReviewProblemInput): Promise<{ id: string }> {
  const client = await createServerSupabase();
  const { error } = await client.rpc("admin_review_ai_problem", {
    p_id: input.id,
    p_note: input.note,
    p_resolved: input.resolved,
  });
  if (error) failed(error);
  return { id: input.id };
}

export async function deleteProblem(input: DeleteProblemInput): Promise<{ id: string }> {
  const client = await createServerSupabase();
  const { error } = await client.rpc("admin_delete_ai_problem", { p_id: input.id });
  if (error) failed(error);
  return { id: input.id };
}

export async function setBlock(input: BlockBuilderInput): Promise<{ builderId: string }> {
  const client = await createServerSupabase();
  const { error } = await client.rpc("admin_set_builder_ai_block", {
    p_builder_id: input.builderId,
    p_blocked: input.blocked,
  });
  if (error) failed(error);
  return { builderId: input.builderId };
}
