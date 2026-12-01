import { ActionError } from "@/server/actions/normalise-error";
import type { DeleteAdFormInput, SaveAdFormInput } from "./schemas";

/**
 * Linking Meta and Google lead forms to projects (ADR-229 part B), apart from the code that reaches the database so the
 * rules can be tested with a stand-in. The real store (`service.ts`) writes `ad_lead_forms` as the signed-in admin;
 * the table's policies let only the super admin read or change it, and a trigger audits each change.
 */

/** What the database says when a write fails. */
export interface AdFormFailure {
  code?: string | undefined;
}

export interface AdFormStore {
  insert(input: SaveAdFormInput): Promise<{ id: string | null; error: AdFormFailure | null }>;
  update(
    id: string,
    input: SaveAdFormInput,
  ): Promise<{ id: string | null; error: AdFormFailure | null }>;
  remove(id: string): Promise<{ id: string | null; error: AdFormFailure | null }>;
}

function adFormError(failure: AdFormFailure): ActionError {
  // The same platform and form id are already linked: one form points to one project only.
  if (failure.code === "23505") {
    return new ActionError("VALIDATION", "That form is already linked", {
      fieldErrors: { formId: [{ key: "validation.adFormTaken" }] },
    });
  }
  // The project is gone.
  if (failure.code === "23503") {
    return new ActionError("VALIDATION", "That project was not found", {
      fieldErrors: { projectId: [{ key: "validation.invalid" }] },
    });
  }
  if (failure.code === "23514") {
    return new ActionError("VALIDATION", "The form id is not valid", {
      fieldErrors: { formId: [{ key: "validation.adFormId" }] },
    });
  }
  if (failure.code === "42501") return new ActionError("FORBIDDEN", "Only the admin can do that.");
  return new ActionError("INTERNAL", "The ad form could not be saved");
}

/** Adds a link, or changes one. A change to a link that is gone (or hidden by the policy) is NOT_FOUND. */
export async function saveAdForm(
  store: AdFormStore,
  input: SaveAdFormInput,
): Promise<{ adFormId: string }> {
  const { id, error } = input.id ? await store.update(input.id, input) : await store.insert(input);
  if (error) throw adFormError(error);
  if (!id) throw new ActionError("NOT_FOUND", "That ad form was not found");
  return { adFormId: id };
}

/** Removes a link. Leads that already came in keep their project. */
export async function deleteAdForm(
  store: AdFormStore,
  input: DeleteAdFormInput,
): Promise<{ adFormId: string }> {
  const { id, error } = await store.remove(input.id);
  if (error) throw adFormError(error);
  if (!id) throw new ActionError("NOT_FOUND", "That ad form was not found");
  return { adFormId: id };
}
