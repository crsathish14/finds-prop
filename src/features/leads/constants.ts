/** The states a project lead can be in, as `project_leads.status` holds them (BR-46, BR-47: the only thing a builder changes). */
export const LEAD_STATUSES = ["new", "contacted", "closed"] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

/** The state chips and box above the leads list: every state, or one. */
export const LEAD_STATE_FILTERS = ["all", ...LEAD_STATUSES] as const;
export type LeadStateFilter = (typeof LEAD_STATE_FILTERS)[number];

/**
 * What the visitor asked for, as `project_leads.kind` holds it. `referral` is a customer the admin shared with the
 * builder ("Referred by findsprop", ADR-226), with its own kind (`REFERRAL_KINDS`).
 */
export const LEAD_KINDS = ["enquiry", "site_visit", "brochure", "referral"] as const;
export type LeadKind = (typeof LEAD_KINDS)[number];

/** Why a referral was made: the customer pressed Call back, or opted in to be contacted (ADR-226). */
export const REFERRAL_KINDS = ["call_back", "interest"] as const;
export type ReferralKind = (typeof REFERRAL_KINDS)[number];

/** Where a form submission stands with the CRM, as `form_submissions.crm_status` holds it. */
export const CRM_STATUSES = ["not_applicable", "pending", "success", "failed"] as const;
export type CrmStatus = (typeof CRM_STATUSES)[number];

/** The CRM box above the submissions list: any state, or one. */
export const CRM_FILTERS = ["any", ...CRM_STATUSES] as const;
export type CrmFilter = (typeof CRM_FILTERS)[number];

/** The date choices of the submissions list: the last 7, 30 or 90 days, or all of it. */
export const SUBMISSION_RANGES = ["7", "30", "90", "all"] as const;
export type SubmissionRange = (typeof SUBMISSION_RANGES)[number];
export const DEFAULT_SUBMISSION_RANGE: SubmissionRange = "30";

/** Rows on one page of either list. */
export const LEADS_PAGE_SIZE = 25;
export const SUBMISSIONS_PAGE_SIZE = 25;

/**
 * The Lead inbox (ADR-229): leads the admin typed in, or that an ad platform sent, wait here until the admin sends
 * them to the project's builder. Where a lead came from, as `lead_inbox.source` holds it. Only the admin sees it.
 */
export const INBOX_SOURCES = [
  "meta_ad",
  "google_ad",
  "phone_call",
  "whatsapp",
  "walk_in",
  "other",
] as const;
export type InboxSource = (typeof INBOX_SOURCES)[number];

/** What a lead asks for, as an inbox lead may say (a referral is never typed in). */
export const INBOX_KINDS = ["enquiry", "site_visit", "brochure"] as const;
export type InboxKind = (typeof INBOX_KINDS)[number];

/** Where an inbox lead stands: waiting for the admin, sent to the builder, discarded, or a platform's test lead. */
export const INBOX_STATES = ["waiting", "sent", "discarded", "test"] as const;
export type InboxState = (typeof INBOX_STATES)[number];

/** Why the admin discarded a lead (owner, 1 Dec 2026). */
export const DISCARD_REASONS = [
  "spam",
  "wrong_number",
  "duplicate",
  "not_interested",
  "other",
] as const;
export type DiscardReason = (typeof DISCARD_REASONS)[number];

/** Where an inbox lead was made: typed in by the admin, or sent by Meta or Google (later). */
export const INBOX_ORIGINS = ["manual", "meta", "google"] as const;
export type InboxOrigin = (typeof INBOX_ORIGINS)[number];

/** The ad platforms whose lead forms the admin links to projects (ADR-229 part B), as `ad_lead_forms.platform` holds them. */
export const AD_PLATFORMS = ["meta", "google"] as const;
export type AdPlatform = (typeof AD_PLATFORMS)[number];
/** A platform's form id: digits for both today; letters and simple marks are allowed, like the database check. */
export const AD_FORM_ID_PATTERN = /^[A-Za-z0-9_.:-]{1,200}$/;
/** The longest label the admin gives a link (`ad_lead_forms.label` holds 120). */
export const AD_FORM_LABEL_MAX = 120;

/** Inbox leads on one page. */
export const INBOX_PAGE_SIZE = 25;
/** The longest campaign name (`lead_inbox.campaign` holds 120) and message (1000). */
export const CAMPAIGN_MAX = 120;
export const INBOX_MESSAGE_MAX = 1000;
export const INBOX_NAME_MAX = 80;
export const INBOX_EMAIL_MAX = 254;

/** The longest source the filter takes (`form_submissions.source` holds 200). */
export const SOURCE_MAX = 200;
/** How many recent submissions are read to learn which sources exist. */
export const SOURCE_SAMPLE = 500;
