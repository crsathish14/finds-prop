import { projectTag, tagsAfterProjectChange } from "@/lib/cache-tags";
import { z } from "zod";
import { chatTurnSchema, reportProblemSchema, type ChatTurnInput } from "./ai-chat-schema";
import type { ProjectDone } from "./project-service";
import {
  fillFromPdfSchema,
  fillFromTextSchema,
  createDraftSchema,
  createMyDraftSchema,
  deleteDraftSchema,
  saveDraftAdminSchema,
  saveDraftStepSchema,
  submitProjectSchema,
  type CreateMyDraftInput,
} from "./draft-schemas";
import {
  createMyProjectSchema,
  createProjectSchema,
  updateMyProjectSchema,
  updateProjectSchema,
} from "./schemas";

/**
 * How the project form's actions run, kept apart from the "use server" file so a test can build them (S7-T02). There
 * is one pair for the admin (a super admin) and one for a builder (the role and an active record, agents included),
 * because the two forms differ in what they may send; each is limited with the user's other project saves
 * (`project_save`, 60 an hour: a long editing session is well inside it, a stuck script is not). No idempotency key:
 * saving sets values, so a repeat changes nothing more, and a second "create" with the same address is refused by
 * the database (the address is unique). A project shows on its public pages once it is approved, so a save refreshes
 * its page and the lists, and the old address's page too when the address changed. The database audits projects, with
 * the admin or the builder as the actor, so there is no `audit` entry here.
 */
const refresh = (done: ProjectDone): string[] => [
  ...tagsAfterProjectChange(done.slug),
  ...(done.previousSlug ? [projectTag(done.previousSlug)] : []),
];

export const createProjectConfig = {
  name: "createProject",
  input: createProjectSchema,
  auth: { role: "super_admin" as const },
  rateLimit: { scope: "project_save" as const },
  invalidate: refresh,
};

export const updateProjectConfig = {
  name: "updateProject",
  input: updateProjectSchema,
  auth: { role: "super_admin" as const },
  rateLimit: { scope: "project_save" as const },
  invalidate: refresh,
};

export const createMyProjectConfig = {
  name: "createMyProject",
  input: createMyProjectSchema,
  auth: { role: "builder" as const },
  rateLimit: { scope: "project_save" as const },
  invalidate: refresh,
};

export const updateMyProjectConfig = {
  name: "updateMyProject",
  input: updateMyProjectSchema,
  auth: { role: "builder" as const },
  rateLimit: { scope: "project_save" as const },
  invalidate: refresh,
};

/**
 * The stepped flow's actions (ADR-254), again one of each for the admin (acting for a builder) and the builder. Each is
 * counted with the user's other project saves. Starting a draft carries the form's idempotency key, so a double press
 * makes one draft. A draft is public nowhere and a sent project waits for review, so nothing is invalidated.
 */
export const createDraftConfig = {
  name: "createDraft",
  input: createDraftSchema,
  auth: { role: "super_admin" as const },
  rateLimit: { scope: "project_save" as const },
  idempotencyKey: (input: CreateMyDraftInput) => input.idempotencyKey,
};

export const createMyDraftConfig = {
  name: "createMyDraft",
  input: createMyDraftSchema,
  auth: { role: "builder" as const },
  rateLimit: { scope: "project_save" as const },
  idempotencyKey: (input: CreateMyDraftInput) => input.idempotencyKey,
};

export const saveDraftStepConfig = {
  name: "saveDraftStep",
  input: saveDraftStepSchema,
  auth: { role: "super_admin" as const },
  rateLimit: { scope: "project_save" as const },
};

/** The Admin step of a draft. The admin only: a builder has no such step, and the database refuses the same writes. */
export const saveDraftAdminConfig = {
  name: "saveDraftAdmin",
  input: saveDraftAdminSchema,
  auth: { role: "super_admin" as const },
  rateLimit: { scope: "project_save" as const },
};

export const saveMyDraftStepConfig = {
  name: "saveMyDraftStep",
  input: saveDraftStepSchema,
  auth: { role: "builder" as const },
  rateLimit: { scope: "project_save" as const },
};

export const deleteDraftConfig = {
  name: "deleteDraft",
  input: deleteDraftSchema,
  auth: { role: "super_admin" as const },
  rateLimit: { scope: "project_save" as const },
};

export const deleteMyDraftConfig = {
  name: "deleteMyDraft",
  input: deleteDraftSchema,
  auth: { role: "builder" as const },
  rateLimit: { scope: "project_save" as const },
};

export const submitProjectConfig = {
  name: "submitProject",
  input: submitProjectSchema,
  auth: { role: "super_admin" as const },
  rateLimit: { scope: "project_save" as const },
};

export const submitMyProjectConfig = {
  name: "submitMyProject",
  input: submitProjectSchema,
  auth: { role: "builder" as const },
  rateLimit: { scope: "project_save" as const },
};

/**
 * The AI fill-in from pasted text (ADR-257), one for the builder and one for the admin (who may paste a builder's
 * message and finish for them). Each press is one paid call, counted at 10 a day per user (`builder_ai_fill`) before
 * the call. It writes nothing to a project, so there is nothing to invalidate and no idempotency claim: the button is
 * disabled while a call runs, and a second press is a second use of the day's ten.
 */
export const fillMyProjectFromTextConfig = {
  name: "fillMyProjectFromText",
  input: fillFromTextSchema,
  auth: { role: "builder" as const },
  rateLimit: { scope: "builder_ai_fill" as const },
};

export const fillProjectFromTextConfig = {
  name: "fillProjectFromText",
  input: fillFromTextSchema,
  auth: { role: "super_admin" as const },
  rateLimit: { scope: "builder_ai_fill" as const },
};

/**
 * The same fill-in from a brochure PDF (ADR-258): one for the builder, one for the admin. The same count as pasted text
 * (10 a day per person, `builder_ai_fill`), taken before the call. Nothing is written to a project.
 */
export const fillMyProjectFromPdfConfig = {
  name: "fillMyProjectFromPdf",
  input: fillFromPdfSchema,
  auth: { role: "builder" as const },
  rateLimit: { scope: "builder_ai_fill" as const },
};

export const fillProjectFromPdfConfig = {
  name: "fillProjectFromPdf",
  input: fillFromPdfSchema,
  auth: { role: "super_admin" as const },
  rateLimit: { scope: "builder_ai_fill" as const },
};

/**
 * The AI chat (ADR-259): one turn is one paid call. The loop guard here is 40 turns an hour per person
 * (`builder_ai_chat`); the chat's own 30 calls and the day's count are taken in the service, where a refusal can be
 * written to the usage numbers with its reason. Each message carries a key, so the same message sent twice (a double
 * press, a retried request) is one turn and one paid call. Nothing is written to a project.
 */
export const chatMyProjectConfig = {
  name: "chatMyProject",
  input: chatTurnSchema,
  auth: { role: "builder" as const },
  rateLimit: { scope: "builder_ai_chat" as const },
  idempotencyKey: (input: ChatTurnInput) => input.messageKey,
};

export const chatProjectConfig = {
  name: "chatProject",
  input: chatTurnSchema,
  auth: { role: "super_admin" as const },
  rateLimit: { scope: "builder_ai_chat" as const },
  idempotencyKey: (input: ChatTurnInput) => input.messageKey,
};

/**
 * "Report a problem" (ADR-259): the builder sends the chat as it was on screen and what it filled. The database masks
 * phone numbers and email addresses, keeps it 30 days and shows it to a super admin only. Ten an hour is far more than
 * a person needs; it stops a script filling the table.
 */
export const reportMyAiProblemConfig = {
  name: "reportMyAiProblem",
  input: reportProblemSchema,
  auth: { role: "builder" as const },
  rateLimit: { scope: "builder_ai_report" as const },
};

export const reportAiProblemConfig = {
  name: "reportAiProblem",
  input: reportProblemSchema,
  auth: { role: "super_admin" as const },
  rateLimit: { scope: "builder_ai_report" as const },
};

/** The builder deletes every report they have sent, at once. It takes nothing in. */
export const deleteMyAiReportsConfig = {
  name: "deleteMyAiReports",
  input: z.object({}),
  auth: { role: "builder" as const },
  rateLimit: { scope: "builder_ai_report" as const },
};
