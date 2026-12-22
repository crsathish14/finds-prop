import { blockBuilderSchema, deleteProblemSchema, reviewProblemSchema } from "./schemas";

/**
 * How the AI screens' actions run (ADR-259). Only the super admin; counted with the admin's other edits
 * (`admin_edit`). Each sets a value or deletes a row, so a repeat changes nothing more. The database writes the audit
 * entry (`ai_problem.reviewed`, `ai_problem.deleted`, `ai_block.changed`: ids only, never text). Nothing public
 * changes, so no cache tags are refreshed.
 */
export const reviewAiProblemConfig = {
  name: "reviewAiProblem",
  input: reviewProblemSchema,
  auth: { role: "super_admin" as const },
  rateLimit: { scope: "admin_edit" as const },
};

export const deleteAiProblemConfig = {
  name: "deleteAiProblem",
  input: deleteProblemSchema,
  auth: { role: "super_admin" as const },
  rateLimit: { scope: "admin_edit" as const },
};

export const setBuilderAiBlockConfig = {
  name: "setBuilderAiBlock",
  input: blockBuilderSchema,
  auth: { role: "super_admin" as const },
  rateLimit: { scope: "admin_edit" as const },
};
