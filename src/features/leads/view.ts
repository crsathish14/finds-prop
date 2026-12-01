import { z } from "zod";
import {
  AD_PLATFORMS,
  CRM_STATUSES,
  DISCARD_REASONS,
  INBOX_KINDS,
  INBOX_ORIGINS,
  INBOX_SOURCES,
  INBOX_STATES,
  LEAD_KINDS,
  LEAD_STATUSES,
  REFERRAL_KINDS,
  type AdPlatform,
  type CrmStatus,
  type DiscardReason,
  type InboxKind,
  type InboxOrigin,
  type InboxSource,
  type InboxState,
  type LeadKind,
  type LeadStatus,
  type ReferralKind,
} from "./constants";

/** One project lead as the admin's Leads page shows it (S7-T07). Dates are ISO text; the screen formats them. */
export interface LeadView {
  id: string;
  projectId: string;
  projectName: string;
  kind: LeadKind;
  /** For a "Referred by findsprop" lead: call back or interest (ADR-226); null for every other kind. */
  referralKind: ReferralKind | null;
  name: string;
  /** Digits only, as stored. */
  phone: string;
  email: string | null;
  message: string | null;
  /** yyyy-mm-dd, for a site visit. */
  visitDate: string | null;
  status: LeadStatus;
  createdAt: string;
  /**
   * Where the lead came from, for the admin only (ADR-229): the inbox source of a lead the admin sent, "website" for
   * any other. Left out of the builder's list, which never reads it.
   */
  source?: InboxSource | "website";
  /** The campaign the admin typed for a sent inbox lead, for the admin only. */
  campaign?: string | null;
  /** True when Meta or Google sent the lead by itself (ADR-229 part B), for the admin only. */
  automatic?: boolean;
}

export interface LeadsPage {
  leads: LeadView[];
  /** The number of leads the filters match in all. */
  total: number;
  nextCursor: string | null;
}

/** An answer on a form, as it was stored. */
export type AnswerValue = string | number | boolean | string[];

export interface SubmissionAnswer {
  key: string;
  /** The question's words from the form as it is now, or the key when the form no longer has it. */
  label: string;
  value: AnswerValue;
}

/** How a submission stands with the CRM. */
export interface SubmissionCrm {
  status: CrmStatus;
  httpStatus: number | null;
  attempts: number;
  /** When the next automatic retry is due, for a failed one that still has attempts left. */
  nextRetryAt: string | null;
  lastError: string | null;
  /** The CRM's own id for the lead, once delivered. */
  leadId: string | null;
}

/** One form submission as the admin's submissions list and its details show it. */
export interface SubmissionView {
  id: string;
  formName: string;
  projectName: string | null;
  name: string | null;
  mobile: string | null;
  email: string | null;
  source: string | null;
  /** The CRM connection that took the submission (its name), or null when none has: not linked, or since deleted. */
  agentName: string | null;
  crm: SubmissionCrm;
  /** The answers other than the name, mobile and email, which have their own fields. */
  answers: SubmissionAnswer[];
  createdAt: string;
}

export interface SubmissionsPage {
  submissions: SubmissionView[];
  total: number;
  nextCursor: string | null;
  /** When the page was read (ms), so "in 30 minutes" is worked out from one moment on the server and in the browser. */
  readAt: number;
}

/** The numbers on the two tabs: every project lead and every form submission, whatever the filters. */
export interface LeadCounts {
  leads: number;
  submissions: number;
  /** Inbox leads waiting for the admin (ADR-229). */
  waiting: number;
}

/** The choices of the filters. */
export interface FilterOptions {
  projects: { id: string; name: string }[];
  forms: { id: string; name: string }[];
  sources: string[];
}

export interface LeadDbRow {
  id: string;
  project_id: string;
  kind: string;
  referral_kind?: string | null;
  name: string;
  phone: string;
  email: string | null;
  message: string | null;
  visit_date: string | null;
  status: string;
  created_at: string;
  projects: { name: string } | null;
  /** Read only by the admin's list: the inbox row the lead was sent from, if any (an embedded list of one or none). */
  lead_inbox?: { source: string; campaign: string | null; origin?: string }[] | null;
}

const isOneOf = <T extends string>(list: readonly T[], value: string): value is T =>
  (list as readonly string[]).includes(value);

/** Pure: the rows as views. A row with a kind or state this page does not know is left out and counted, so one odd row never breaks the list. */
export function toLeadViews(rows: LeadDbRow[]): { leads: LeadView[]; skipped: number } {
  const leads: LeadView[] = [];
  let skipped = 0;
  for (const row of rows) {
    if (!isOneOf(LEAD_KINDS, row.kind) || !isOneOf(LEAD_STATUSES, row.status)) {
      skipped += 1;
      continue;
    }
    const referral = row.referral_kind ?? null;
    const referralKind = referral !== null && isOneOf(REFERRAL_KINDS, referral) ? referral : null;
    // A referral always has its kind (a database check says so); one without is an odd row, left out.
    if (row.kind === "referral" && referralKind === null) {
      skipped += 1;
      continue;
    }
    leads.push({
      id: row.id,
      projectId: row.project_id,
      projectName: row.projects?.name ?? "",
      kind: row.kind,
      referralKind: row.kind === "referral" ? referralKind : null,
      name: row.name,
      phone: row.phone,
      email: row.email,
      message: row.message,
      visitDate: row.visit_date,
      status: row.status,
      createdAt: row.created_at,
      ...(row.lead_inbox === undefined ? {} : sourceOf(row.lead_inbox)),
    });
  }
  return { leads, skipped };
}

/** The admin's source and campaign of a lead: from the inbox row it was sent from, or "website" when there is none. */
function sourceOf(inbox: { source: string; campaign: string | null; origin?: string }[] | null): {
  source: InboxSource | "website";
  campaign: string | null;
  automatic: boolean;
} {
  const sent = inbox?.[0];
  if (!sent || !isOneOf(INBOX_SOURCES, sent.source)) {
    return { source: "website", campaign: null, automatic: false };
  }
  return {
    source: sent.source,
    campaign: sent.campaign,
    automatic: sent.origin === "meta" || sent.origin === "google",
  };
}

/** One lead of the admin's Lead inbox (ADR-229). Dates are ISO text; the screen formats them. */
export interface InboxLeadView {
  id: string;
  origin: InboxOrigin;
  source: InboxSource;
  campaign: string | null;
  /** The ad platform's form id of a lead Meta or Google sent; null for a lead typed in. */
  formId: string | null;
  projectId: string | null;
  projectName: string | null;
  /** The builder of the project, named in the Send question. */
  builderName: string | null;
  kind: InboxKind;
  visitDate: string | null;
  name: string | null;
  /** Digits only, as stored. */
  phone: string | null;
  email: string | null;
  message: string | null;
  state: InboxState;
  discardReason: DiscardReason | null;
  createdAt: string;
  sentAt: string | null;
}

/** What the duplicate warning shows: the newest lead for the project and phone in 30 days, and the other waiting ones. */
export interface InboxDuplicates {
  lastLeadAt: string | null;
  waiting: number;
}

export interface InboxPage {
  leads: InboxLeadView[];
  /** The number of inbox leads in this state in all. */
  total: number;
  nextCursor: string | null;
}

export interface InboxDbRow {
  id: string;
  origin: string;
  source: string;
  campaign: string | null;
  platform_form_id: string | null;
  project_id: string | null;
  kind: string;
  visit_date: string | null;
  name: string | null;
  phone: string | null;
  email: string | null;
  message: string | null;
  state: string;
  discard_reason: string | null;
  created_at: string;
  sent_at: string | null;
  projects: { name: string; builders: { name: string } | null } | null;
}

/** Pure: the inbox rows as views. A row with a value this page does not know is left out and counted. */
export function toInboxViews(rows: InboxDbRow[]): { leads: InboxLeadView[]; skipped: number } {
  const leads: InboxLeadView[] = [];
  let skipped = 0;
  for (const row of rows) {
    if (
      !isOneOf(INBOX_ORIGINS, row.origin) ||
      !isOneOf(INBOX_SOURCES, row.source) ||
      !isOneOf(INBOX_KINDS, row.kind) ||
      !isOneOf(INBOX_STATES, row.state)
    ) {
      skipped += 1;
      continue;
    }
    const reason =
      row.discard_reason !== null && isOneOf(DISCARD_REASONS, row.discard_reason)
        ? row.discard_reason
        : null;
    leads.push({
      id: row.id,
      origin: row.origin,
      source: row.source,
      campaign: row.campaign,
      formId: row.platform_form_id,
      projectId: row.project_id,
      projectName: row.projects?.name ?? null,
      builderName: row.projects?.builders?.name ?? null,
      kind: row.kind,
      visitDate: row.visit_date,
      name: row.name,
      phone: row.phone,
      email: row.email,
      message: row.message,
      state: row.state,
      discardReason: reason,
      createdAt: row.created_at,
      sentAt: row.sent_at,
    });
  }
  return { leads, skipped };
}

export interface SubmissionDbRow {
  id: string;
  form_id: string | null;
  form_name: string;
  name: string | null;
  mobile: string | null;
  email: string | null;
  data: unknown;
  source: string | null;
  crm_status: string;
  crm_lead_id: string | null;
  crm_http_status: number | null;
  crm_attempts: number;
  next_retry_at: string | null;
  last_error: string | null;
  created_at: string;
  projects: { name: string } | null;
  crm_integrations: { name: string } | null;
}

/** The questions of a form by key: only `key` and `label` are read, so a form saved by a later builder still reads. */
const formFieldsLabels = z.array(z.object({ key: z.string(), label: z.string() }));

/** Pure: the question text of each stored form, by form id and answer key. A form whose fields cannot be read has none. */
export function toFieldLabels(
  forms: { id: string; fields: unknown }[],
): Map<string, Map<string, string>> {
  const byForm = new Map<string, Map<string, string>>();
  for (const form of forms) {
    const parsed = formFieldsLabels.safeParse(form.fields);
    byForm.set(
      form.id,
      new Map(parsed.success ? parsed.data.map((field) => [field.key, field.label]) : []),
    );
  }
  return byForm;
}

/** The keys that have their own fields on a submission and so are not listed with the answers. */
const OWN_FIELDS = new Set(["name", "mobile", "email"]);

const isAnswer = (value: unknown): value is AnswerValue =>
  typeof value === "string" ||
  typeof value === "number" ||
  typeof value === "boolean" ||
  (Array.isArray(value) && value.every((item) => typeof item === "string"));

/** Pure: the answers of a submission in the order of the form's questions, then any the form no longer has. */
export function toAnswers(
  data: unknown,
  labels: Map<string, string> | undefined,
): SubmissionAnswer[] {
  if (typeof data !== "object" || data === null || Array.isArray(data)) return [];
  const stored = Object.entries(data).filter(
    ([key, value]) => !OWN_FIELDS.has(key) && isAnswer(value),
  ) as [string, AnswerValue][];
  const position = (key: string): number => {
    const index = labels ? [...labels.keys()].indexOf(key) : -1;
    return index === -1 ? Number.MAX_SAFE_INTEGER : index;
  };
  return stored
    .map(([key, value]) => ({ key, label: labels?.get(key) ?? key, value }))
    .sort((first, second) => position(first.key) - position(second.key));
}

/** Pure: the rows as views. A row with a CRM state this page does not know is left out and counted. */
export function toSubmissionViews(
  rows: SubmissionDbRow[],
  labels: Map<string, Map<string, string>>,
): { submissions: SubmissionView[]; skipped: number } {
  const submissions: SubmissionView[] = [];
  let skipped = 0;
  for (const row of rows) {
    if (!isOneOf(CRM_STATUSES, row.crm_status)) {
      skipped += 1;
      continue;
    }
    submissions.push({
      id: row.id,
      formName: row.form_name,
      projectName: row.projects?.name ?? null,
      name: row.name,
      mobile: row.mobile,
      email: row.email,
      source: row.source,
      agentName: row.crm_integrations?.name ?? null,
      crm: {
        status: row.crm_status,
        httpStatus: row.crm_http_status,
        attempts: row.crm_attempts,
        nextRetryAt: row.next_retry_at,
        lastError: row.last_error,
        leadId: row.crm_lead_id,
      },
      answers: toAnswers(row.data, row.form_id ? labels.get(row.form_id) : undefined),
      createdAt: row.created_at,
    });
  }
  return { submissions, skipped };
}

/** Pure: the sources seen, once each, in alphabetical order. */
export function toSources(rows: { source: string | null }[]): string[] {
  return [...new Set(rows.flatMap((row) => (row.source ? [row.source] : [])))].sort(
    (first, second) => first.localeCompare(second),
  );
}

/** One link from a Meta or Google lead form to a project (ADR-229 part B), as the Ad forms tab shows it. */
export interface AdFormView {
  id: string;
  platform: AdPlatform;
  formId: string;
  projectId: string;
  projectName: string;
  label: string | null;
  active: boolean;
  createdAt: string;
}

export interface AdFormDbRow {
  id: string;
  platform: string;
  form_id: string;
  project_id: string;
  label: string | null;
  active: boolean;
  created_at: string;
  projects: { name: string } | null;
}

/** Pure: the links as views. A row with a platform this page does not know is left out and counted. */
export function toAdFormViews(rows: AdFormDbRow[]): { forms: AdFormView[]; skipped: number } {
  const forms: AdFormView[] = [];
  let skipped = 0;
  for (const row of rows) {
    if (!isOneOf(AD_PLATFORMS, row.platform)) {
      skipped += 1;
      continue;
    }
    forms.push({
      id: row.id,
      platform: row.platform,
      formId: row.form_id,
      projectId: row.project_id,
      projectName: row.projects?.name ?? "",
      label: row.label,
      active: row.active,
      createdAt: row.created_at,
    });
  }
  return { forms, skipped };
}
