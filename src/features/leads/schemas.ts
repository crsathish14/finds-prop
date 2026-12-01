import { z } from "zod";
import { normaliseIndianMobile } from "@/lib/phone";
import {
  AD_FORM_ID_PATTERN,
  AD_FORM_LABEL_MAX,
  AD_PLATFORMS,
  CAMPAIGN_MAX,
  CRM_FILTERS,
  DEFAULT_SUBMISSION_RANGE,
  DISCARD_REASONS,
  INBOX_EMAIL_MAX,
  INBOX_KINDS,
  INBOX_MESSAGE_MAX,
  INBOX_NAME_MAX,
  INBOX_SOURCES,
  INBOX_STATES,
  LEAD_STATE_FILTERS,
  LEAD_STATUSES,
  SOURCE_MAX,
  SUBMISSION_RANGES,
} from "./constants";

/**
 * What the admin's Leads page sends (S7-T07, FR-ADM-06). A schema message is a key under `validation.*`; the screen
 * looks the words up (ADR-035). Nothing here says who is asking: the admin is the session.
 */
const uuid = z.uuid({ error: "validation.invalid" }).transform((value) => value.toLowerCase());

/** One lead's new state: the only column of a lead that can be changed (BR-47). */
export const setLeadStatusSchema = z.object({
  leadId: uuid,
  status: z.enum(LEAD_STATUSES, { error: "validation.invalid" }),
});
export type SetLeadStatusInput = z.infer<typeof setLeadStatusSchema>;

const clean = (typed: unknown): unknown => {
  const first = Array.isArray(typed) ? typed[0] : typed;
  return typeof first === "string" ? first.trim() : undefined;
};

const optionalUuid = z
  .preprocess(
    clean,
    z.uuid().transform((value) => value.toLowerCase()),
  )
  .optional()
  .catch(undefined);

const cursor = z.preprocess(clean, z.string().min(1).max(300)).optional().catch(undefined);

/**
 * The Leads page's address bar and its "Show more": a project, a state and the page cursor. A value that is not
 * valid is dropped, so a mistyped address shows the whole list instead of an error.
 */
export const leadFilterSchema = z.object({
  project: optionalUuid,
  status: z.preprocess(clean, z.enum(LEAD_STATE_FILTERS)).catch("all"),
  after: cursor,
});
export type LeadFilters = z.infer<typeof leadFilterSchema>;

/**
 * The form submissions' address bar and "Show more": the date range, the form, the project, the source, the CRM
 * state and the page cursor. Anything not valid is dropped, as above.
 */
export const submissionFilterSchema = z.object({
  range: z.preprocess(clean, z.enum(SUBMISSION_RANGES)).catch(DEFAULT_SUBMISSION_RANGE),
  form: optionalUuid,
  project: optionalUuid,
  source: z.preprocess(clean, z.string().min(1).max(SOURCE_MAX)).optional().catch(undefined),
  crm: z.preprocess(clean, z.enum(CRM_FILTERS)).catch("any"),
  after: cursor,
});
export type SubmissionFilters = z.infer<typeof submissionFilterSchema>;

/**
 * The Lead inbox (ADR-229). What the admin types in the Add lead drawer, or corrects on a waiting lead (`id` set).
 * The phone is a 10-digit Indian mobile in any common form ("98765 43210", "+91 98765-43210") and is stored as its
 * digits with the country code ("919876543210"), like every other lead. Empty optional texts become null. A visit date
 * is kept only for a site visit; it may still be empty while the lead waits (sending needs it, the database checks).
 */
const trimmed = (value: unknown): unknown => (typeof value === "string" ? value.trim() : value);
const optionalText = (max: number) =>
  z.preprocess(
    (value) => {
      const text = trimmed(value);
      return text === "" || text === undefined ? null : text;
    },
    z.string().max(max, { error: "validation.tooLong" }).nullable(),
  );
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

export const saveInboxLeadSchema = z
  .object({
    id: uuid.optional(),
    projectId: z.preprocess((value) => (value === "" ? null : value), uuid.nullable()),
    kind: z.enum(INBOX_KINDS, { error: "validation.invalid" }),
    visitDate: z.preprocess(
      (value) => (value === "" || value === undefined ? null : value),
      z.string().regex(ISO_DAY, { error: "validation.visitDateRange" }).nullable(),
    ),
    name: z.preprocess(
      trimmed,
      z
        .string({ error: "validation.nameTooShort" })
        .min(2, { error: "validation.nameTooShort" })
        .max(INBOX_NAME_MAX, { error: "validation.tooLong" }),
    ),
    phone: z.preprocess(
      trimmed,
      z.string({ error: "validation.phoneInvalid" }).transform((typed, context) => {
        const e164 = normaliseIndianMobile(typed);
        if (e164 === null) {
          context.addIssue({ code: "custom", message: "validation.phoneInvalid" });
          return z.NEVER;
        }
        return e164.slice(1);
      }),
    ),
    email: z.preprocess(
      (value) => {
        const text = trimmed(value);
        return text === "" || text === undefined ? null : text;
      },
      z
        .email({ error: "validation.emailInvalid" })
        .max(INBOX_EMAIL_MAX, { error: "validation.emailInvalid" })
        .nullable(),
    ),
    message: optionalText(INBOX_MESSAGE_MAX),
    source: z.enum(INBOX_SOURCES, { error: "validation.invalid" }),
    campaign: optionalText(CAMPAIGN_MAX),
    /** A fresh key from the drawer each time it opens, so a double click saves once. */
    idempotencyKey: z.uuid({ error: "validation.invalid" }),
  })
  .transform((lead) => ({
    ...lead,
    visitDate: lead.kind === "site_visit" ? lead.visitDate : null,
  }));
export type SaveInboxLeadInput = z.infer<typeof saveInboxLeadSchema>;

/** One inbox lead to send to its builder. */
export const sendInboxLeadSchema = z.object({ id: uuid });
export type SendInboxLeadInput = z.infer<typeof sendInboxLeadSchema>;

/** One inbox lead to discard, and why. */
export const discardInboxLeadSchema = z.object({
  id: uuid,
  reason: z.enum(DISCARD_REASONS, { error: "validation.invalid" }),
});
export type DiscardInboxLeadInput = z.infer<typeof discardInboxLeadSchema>;

/** The duplicate warning's question: this project and phone, leaving out the lead being looked at. */
export const inboxDuplicatesSchema = z.object({
  projectId: uuid,
  phone: z.string().transform((typed, context) => {
    const e164 = normaliseIndianMobile(typed);
    if (e164 === null) {
      context.addIssue({ code: "custom", message: "validation.phoneInvalid" });
      return z.NEVER;
    }
    return e164.slice(1);
  }),
  excludeId: uuid.optional(),
});
export type InboxDuplicatesInput = z.infer<typeof inboxDuplicatesSchema>;

/** The Lead inbox tab's address bar and "Show more": the state (Waiting by default) and the page cursor. */
export const inboxFilterSchema = z.object({
  state: z.preprocess(clean, z.enum(INBOX_STATES)).catch("waiting"),
  after: cursor,
});
export type InboxFilters = z.infer<typeof inboxFilterSchema>;

/**
 * Linking an ad form to a project (ADR-229 part B): a new link (no id) or a change to one. One form id points to one
 * project per platform; the database says so too.
 */
export const saveAdFormSchema = z.object({
  id: uuid.optional(),
  platform: z.enum(AD_PLATFORMS, { error: "validation.invalid" }),
  formId: z
    .string({ error: "validation.required" })
    .trim()
    .min(1, { error: "validation.required" })
    .refine((value) => value === "" || AD_FORM_ID_PATTERN.test(value), {
      error: "validation.adFormId",
    }),
  projectId: z.uuid({ error: "validation.required" }).transform((value) => value.toLowerCase()),
  label: z
    .string()
    .trim()
    .max(AD_FORM_LABEL_MAX, { error: "validation.tooLong" })
    .optional()
    .transform((value) => (value ? value : undefined)),
  active: z.boolean({ error: "validation.invalid" }),
});
export type SaveAdFormInput = z.infer<typeof saveAdFormSchema>;

/** Removing a link. Leads already in the inbox keep their project. */
export const deleteAdFormSchema = z.object({ id: uuid });
export type DeleteAdFormInput = z.infer<typeof deleteAdFormSchema>;
