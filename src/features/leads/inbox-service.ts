import { ActionError } from "@/server/actions/normalise-error";
import type { FieldError } from "@/types/action";
import type {
  DiscardInboxLeadInput,
  InboxDuplicatesInput,
  SaveInboxLeadInput,
  SendInboxLeadInput,
} from "./schemas";

/**
 * The rules of the Lead inbox (ADR-229), apart from the code that reaches the database so they can be tested with a
 * stand-in. The real store (`service.ts`) calls the admin functions as the signed-in admin; each function checks the
 * caller is the super admin and keeps every rule again. A refusal comes back as the function's own name
 * (`lead_inbox.phone` and so on) and is turned here into the closed set of action errors, with the field it is about,
 * so the drawer can show the words next to the right box.
 */

/** What the database says when a call fails. */
export interface InboxFailure {
  code?: string | undefined;
  message?: string | undefined;
}

/** Calls made as the signed-in admin. Each answers its value, or the failure the database raised. */
export interface InboxStore {
  save(input: SaveInboxLeadInput): Promise<{ id: string | null; error: InboxFailure | null }>;
  send(id: string): Promise<{ leadId: string | null; error: InboxFailure | null }>;
  discard(input: DiscardInboxLeadInput): Promise<{ error: InboxFailure | null }>;
  duplicates(
    input: InboxDuplicatesInput,
  ): Promise<{ lastLeadAt: string | null; waiting: number; error: InboxFailure | null }>;
}

const field = (name: string, key: string): { fieldErrors: Record<string, FieldError[]> } => ({
  fieldErrors: { [name]: [{ key }] },
});

/** The database's refusals, by the name after `lead_inbox.`, as action errors. */
const REFUSALS: Record<string, () => ActionError> = {
  not_admin: () => new ActionError("FORBIDDEN", "Only the admin can do that."),
  not_found: () => new ActionError("NOT_FOUND", "That inbox lead was not found"),
  project_not_found: () =>
    new ActionError(
      "VALIDATION",
      "That project was not found",
      field("projectId", "validation.invalid"),
    ),
  no_project: () =>
    new ActionError(
      "VALIDATION",
      "A project is needed to send",
      field("projectId", "validation.required"),
    ),
  already_sent: () => new ActionError("CONFLICT", "That lead was already sent"),
  not_waiting: () => new ActionError("CONFLICT", "That lead is no longer waiting"),
  name: () =>
    new ActionError(
      "VALIDATION",
      "The name is not valid",
      field("name", "validation.nameTooShort"),
    ),
  phone: () =>
    new ActionError(
      "VALIDATION",
      "The phone is not valid",
      field("phone", "validation.phoneInvalid"),
    ),
  visit_date: () =>
    new ActionError(
      "VALIDATION",
      "The visit date is not valid",
      field("visitDate", "validation.visitDateRange"),
    ),
  email: () =>
    new ActionError(
      "VALIDATION",
      "The email is not valid",
      field("email", "validation.emailInvalid"),
    ),
  message: () =>
    new ActionError(
      "VALIDATION",
      "The message is too long",
      field("message", "validation.invalid"),
    ),
  campaign: () =>
    new ActionError(
      "VALIDATION",
      "The campaign is too long",
      field("campaign", "validation.invalid"),
    ),
  source: () =>
    new ActionError("VALIDATION", "The source is not valid", field("source", "validation.invalid")),
  kind: () =>
    new ActionError("VALIDATION", "The type is not valid", field("kind", "validation.invalid")),
  reason: () =>
    new ActionError("VALIDATION", "The reason is not valid", field("reason", "validation.invalid")),
};

/** Turns what the database raised into an action error. Anything it does not know is an internal error. */
export function mapInboxError(failure: InboxFailure): ActionError {
  const name = /^lead_inbox\.([a-z_]+)$/u.exec(failure.message ?? "")?.[1];
  const refusal = name === undefined ? undefined : REFUSALS[name];
  if (refusal) return refusal();
  if (failure.code === "42501") return new ActionError("FORBIDDEN", "Only the admin can do that.");
  return new ActionError("INTERNAL", "The inbox lead could not be saved");
}

/** Saves a new lead the admin typed in, or the admin's corrections to a waiting one. Answers its inbox id. */
export async function saveInboxLead(
  store: InboxStore,
  input: SaveInboxLeadInput,
): Promise<{ inboxId: string }> {
  const { id, error } = await store.save(input);
  if (error) throw mapInboxError(error);
  if (!id) throw new ActionError("INTERNAL", "The inbox lead could not be saved");
  return { inboxId: id };
}

/**
 * Sends a waiting lead to its project's builder. Answers the inbox id and the new project lead's id; `onSent` is
 * called with the project lead's id once it is stored (the action hands the builder's mail to `after()` there).
 */
export async function sendInboxLead(
  store: InboxStore,
  input: SendInboxLeadInput,
  onSent: (leadId: string) => void,
): Promise<{ inboxId: string; leadId: string }> {
  const { leadId, error } = await store.send(input.id);
  if (error) throw mapInboxError(error);
  if (!leadId) throw new ActionError("INTERNAL", "The inbox lead could not be sent");
  onSent(leadId);
  return { inboxId: input.id, leadId };
}

/** Discards a waiting lead with its reason. */
export async function discardInboxLead(
  store: InboxStore,
  input: DiscardInboxLeadInput,
): Promise<{ inboxId: string }> {
  const { error } = await store.discard(input);
  if (error) throw mapInboxError(error);
  return { inboxId: input.id };
}

/** What the duplicate warning shows: the newest lead for the project and phone in 30 days, and the other waiting ones. */
export interface InboxDuplicates {
  lastLeadAt: string | null;
  waiting: number;
}

export async function checkInboxDuplicates(
  store: InboxStore,
  input: InboxDuplicatesInput,
): Promise<InboxDuplicates> {
  const { lastLeadAt, waiting, error } = await store.duplicates(input);
  if (error) throw mapInboxError(error);
  return { lastLeadAt, waiting };
}
