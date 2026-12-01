import {
  deleteAdFormSchema,
  discardInboxLeadSchema,
  inboxDuplicatesSchema,
  inboxFilterSchema,
  leadFilterSchema,
  saveAdFormSchema,
  saveInboxLeadSchema,
  sendInboxLeadSchema,
  setLeadStatusSchema,
  submissionFilterSchema,
  type SaveInboxLeadInput,
} from "./schemas";
import type { LeadDone } from "./lead-service";

/**
 * How the admin's lead actions run, kept apart from the "use server" file so a test can build them (S7-T07). Only
 * a super admin may call them (the builder's own versions are below, S7-T03). A state change is limited with the admin's other edits (`admin_edit`, 600 an hour: working
 * through a morning of new leads is well inside it, a stuck script is not). No idempotency key: it sets a value, so a
 * repeat changes nothing more. Leads are never shown to the public, so no cache tags are refreshed. The database does
 * not audit leads, so the change adds its own entry to the audit log (`lead.status_changed`, entity `lead` and its
 * id, with the admin as the actor and no details of the lead).
 */
export const setLeadStatusConfig = {
  name: "setLeadStatus",
  input: setLeadStatusSchema,
  auth: { role: "super_admin" as const },
  rateLimit: { scope: "admin_edit" as const },
  audit: {
    action: "lead.status_changed",
    entity: (done: LeadDone) => ({ type: "lead", id: done.leadId }),
  },
};

/**
 * "Show more" on the two lists (S7-T07): reads, so they change nothing and have no cache tags, audit entry or
 * idempotency key. Only a super admin may call them. They have no rate limit of their own: each call reads one page
 * of 25 for a person who is already signed in as an admin.
 */
export const loadMoreLeadsConfig = {
  name: "loadMoreLeads",
  input: leadFilterSchema,
  auth: { role: "super_admin" as const },
};

export const loadMoreSubmissionsConfig = {
  name: "loadMoreSubmissions",
  input: submissionFilterSchema,
  auth: { role: "super_admin" as const },
};

/**
 * The builder's own versions (S7-T03): a lead's state and "Show more" on the project leads list, for the builder role.
 * The database limits a builder to the leads of their own projects (the policies of `project_leads`, and a guard that
 * lets them change only the state), so a lead that is not theirs is "not found", whatever is sent. A state change is
 * limited with the builder's other edits (`builder_edit`, 300 an hour) and adds the same audit entry; "Show more" is a
 * read with no rate limit of its own. A builder has no form submissions, so there is no version of that read.
 */
export const setMyLeadStatusConfig = {
  ...setLeadStatusConfig,
  name: "setMyLeadStatus",
  auth: { role: "builder" as const },
  rateLimit: { scope: "builder_edit" as const },
};

export const loadMoreMyLeadsConfig = {
  ...loadMoreLeadsConfig,
  name: "loadMoreMyLeads",
  auth: { role: "builder" as const },
};

/**
 * The Lead inbox (ADR-229), for the super admin only. Saving, sending and discarding are limited with the admin's other
 * edits (`admin_edit`). The database functions write their own audit entries (`lead_inbox.created`, `.edited`,
 * `.sent`, `.discarded`, ids only), so the actions add none. A save carries the drawer's fresh key, so a double
 * click saves one lead. Sending needs no key: the database sends a lead once
 * and answers "already sent" to a second press. Nothing public is cached from the inbox, so no tags are refreshed.
 */
export const saveInboxLeadConfig = {
  name: "saveInboxLead",
  input: saveInboxLeadSchema,
  auth: { role: "super_admin" as const },
  rateLimit: { scope: "admin_edit" as const },
  idempotencyKey: (input: SaveInboxLeadInput) => input.idempotencyKey,
};

export const sendInboxLeadConfig = {
  name: "sendInboxLead",
  input: sendInboxLeadSchema,
  auth: { role: "super_admin" as const },
  rateLimit: { scope: "admin_edit" as const },
};

export const discardInboxLeadConfig = {
  name: "discardInboxLead",
  input: discardInboxLeadSchema,
  auth: { role: "super_admin" as const },
  rateLimit: { scope: "admin_edit" as const },
};

/** Reads: the duplicate warning and the inbox's "Show more". No limit, audit or key of their own. */
export const checkInboxDuplicatesConfig = {
  name: "checkInboxDuplicates",
  input: inboxDuplicatesSchema,
  auth: { role: "super_admin" as const },
};

export const loadMoreInboxConfig = {
  name: "loadMoreInbox",
  input: inboxFilterSchema,
  auth: { role: "super_admin" as const },
};

/**
 * The ad form links (ADR-229 part B), for the super admin only, limited with the admin's other edits. The table's
 * trigger writes the audit entries (`ad_lead_form.created`, `.updated`, `.deleted`, ids only). A link is set, not
 * made twice (one form id per platform), so no idempotency key. Nothing public is cached from it.
 */
export const saveAdFormConfig = {
  name: "saveAdForm",
  input: saveAdFormSchema,
  auth: { role: "super_admin" as const },
  rateLimit: { scope: "admin_edit" as const },
};

export const deleteAdFormConfig = {
  name: "deleteAdForm",
  input: deleteAdFormSchema,
  auth: { role: "super_admin" as const },
  rateLimit: { scope: "admin_edit" as const },
};
