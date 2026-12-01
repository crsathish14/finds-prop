import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { logger } from "@/server/logger";
import { createServerSupabase } from "@/server/supabase/server";
import type { Database } from "@/types/database.types";
import {
  INBOX_PAGE_SIZE,
  LEADS_PAGE_SIZE,
  SOURCE_SAMPLE,
  SUBMISSIONS_PAGE_SIZE,
  type SubmissionRange,
} from "./constants";
import { decodeCursor, encodeCursor } from "./cursor";
import type { InboxFilters, LeadFilters, SubmissionFilters } from "./schemas";
import {
  toAdFormViews,
  toFieldLabels,
  toInboxViews,
  toLeadViews,
  toSources,
  toSubmissionViews,
  type AdFormView,
  type FilterOptions,
  type InboxPage,
  type LeadCounts,
  type LeadsPage,
  type SubmissionsPage,
} from "./view";

/**
 * The admin's Leads reads (S7-T07, FR-ADM-06), as the signed-in admin through their own session: the policies of
 * `project_leads`, `form_submissions`, `forms` and `projects` let an admin read everything, and anyone else would
 * get nothing (a builder reads only the leads of their own projects). Never cached: the lists must be right after every
 * change. A failed read throws, so the error page shows it. The `read…` functions take the client, so the integration
 * tests can pass the admin's; the `get…` ones make it from the cookies.
 */

type Client = SupabaseClient<Database>;

const LEAD_COLUMNS =
  "id, project_id, kind, referral_kind, name, phone, email, message, visit_date, status, created_at, projects(name)";

const SUBMISSION_COLUMNS =
  "id, form_id, form_name, name, mobile, email, data, source, crm_status, crm_lead_id, crm_http_status, crm_attempts, next_retry_at, last_error, created_at, projects(name), crm_integrations(name)";

/** The "after this row" condition of a newest-first list: older, or the same moment with a smaller id. */
const olderThan = (cursor: { at: string; id: string }) =>
  `created_at.lt.${cursor.at},and(created_at.eq.${cursor.at},id.lt.${cursor.id})`;

/**
 * One page of project leads, newest first, with the number of leads the filters match. With `withSource` (the admin's
 * list only, ADR-229) each lead also says where it came from: the inbox row it was sent from, or "website". The
 * builder's list never asks, so nothing about the source is read for a builder.
 */
export async function readLeadsPage(
  supabase: Client,
  filters: LeadFilters,
  options: { withSource?: boolean } = {},
): Promise<LeadsPage> {
  const cursor = decodeCursor(filters.after);
  let page = supabase.from("project_leads").select(LEAD_COLUMNS);
  let counted = supabase.from("project_leads").select("id", { count: "exact", head: true });
  if (filters.project) {
    page = page.eq("project_id", filters.project);
    counted = counted.eq("project_id", filters.project);
  }
  if (filters.status !== "all") {
    page = page.eq("status", filters.status);
    counted = counted.eq("status", filters.status);
  }
  const ordered = page
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(LEADS_PAGE_SIZE + 1);
  const [rows, count] = await Promise.all([
    cursor ? ordered.or(olderThan(cursor)) : ordered,
    counted,
  ]);
  if (rows.error) {
    logger.error("admin leads could not be read", { errorCode: rows.error.code });
    throw rows.error;
  }
  if (count.error) {
    logger.error("admin leads could not be counted", { errorCode: count.error.code });
    throw count.error;
  }
  const hasMore = rows.data.length > LEADS_PAGE_SIZE;
  const shownRows = hasMore ? rows.data.slice(0, LEADS_PAGE_SIZE) : rows.data;
  const sources = options.withSource
    ? await readSentSources(
        supabase,
        shownRows.map((row) => row.id),
      )
    : null;
  const { leads, skipped } = toLeadViews(
    sources === null
      ? shownRows
      : shownRows.map((row) => ({ ...row, lead_inbox: sources.get(row.id) ?? [] })),
  );
  if (skipped > 0) logger.warn("admin lead rows could not be read", { skipped });
  const last = leads.at(-1);
  return {
    leads,
    total: count.count ?? leads.length,
    nextCursor: hasMore && last ? encodeCursor(last) : null,
  };
}

/** The inbox source and campaign of the leads that were sent from the Lead inbox, by project lead id (admin only). */
async function readSentSources(
  supabase: Client,
  leadIds: string[],
): Promise<Map<string, { source: string; campaign: string | null }[]>> {
  const found = new Map<string, { source: string; campaign: string | null; origin: string }[]>();
  if (leadIds.length === 0) return found;
  const { data, error } = await supabase
    .from("lead_inbox")
    .select("project_lead_id, source, campaign, origin")
    .in("project_lead_id", leadIds);
  if (error) {
    logger.error("admin lead sources could not be read", { errorCode: error.code });
    throw error;
  }
  for (const row of data) {
    if (row.project_lead_id) {
      found.set(row.project_lead_id, [
        { source: row.source, campaign: row.campaign, origin: row.origin },
      ]);
    }
  }
  return found;
}

const INBOX_COLUMNS =
  "id, origin, source, campaign, platform_form_id, project_id, kind, visit_date, name, phone, email, message, state, discard_reason, created_at, sent_at, projects(name, builders(name))";

/** One page of the Lead inbox in one state, newest first, with the number of inbox leads in that state (ADR-229). */
export async function readInboxPage(supabase: Client, filters: InboxFilters): Promise<InboxPage> {
  const cursor = decodeCursor(filters.after);
  const ordered = supabase
    .from("lead_inbox")
    .select(INBOX_COLUMNS)
    .eq("state", filters.state)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(INBOX_PAGE_SIZE + 1);
  const [rows, count] = await Promise.all([
    cursor ? ordered.or(olderThan(cursor)) : ordered,
    supabase
      .from("lead_inbox")
      .select("id", { count: "exact", head: true })
      .eq("state", filters.state),
  ]);
  if (rows.error) {
    logger.error("the lead inbox could not be read", { errorCode: rows.error.code });
    throw rows.error;
  }
  if (count.error) {
    logger.error("the lead inbox could not be counted", { errorCode: count.error.code });
    throw count.error;
  }
  const hasMore = rows.data.length > INBOX_PAGE_SIZE;
  const shownRows = hasMore ? rows.data.slice(0, INBOX_PAGE_SIZE) : rows.data;
  const { leads, skipped } = toInboxViews(shownRows);
  if (skipped > 0) logger.warn("lead inbox rows could not be read", { skipped });
  const last = leads.at(-1);
  return {
    leads,
    total: count.count ?? leads.length,
    nextCursor: hasMore && last ? encodeCursor(last) : null,
  };
}

/** The moment a date range starts, as an ISO time; null for "all". */
export function rangeStart(range: SubmissionRange, now: Date): string | null {
  if (range === "all") return null;
  return new Date(now.getTime() - Number(range) * 24 * 60 * 60 * 1000).toISOString();
}

/** One page of form submissions, newest first, with the answers labelled by the forms' own questions and the number of submissions the filters match. */
export async function readSubmissionsPage(
  supabase: Client,
  filters: SubmissionFilters,
  now: Date,
): Promise<SubmissionsPage> {
  const cursor = decodeCursor(filters.after);
  const since = rangeStart(filters.range, now);
  let page = supabase.from("form_submissions").select(SUBMISSION_COLUMNS);
  let counted = supabase.from("form_submissions").select("id", { count: "exact", head: true });
  if (since) {
    page = page.gte("created_at", since);
    counted = counted.gte("created_at", since);
  }
  if (filters.form) {
    page = page.eq("form_id", filters.form);
    counted = counted.eq("form_id", filters.form);
  }
  if (filters.project) {
    page = page.eq("project_id", filters.project);
    counted = counted.eq("project_id", filters.project);
  }
  if (filters.source) {
    page = page.eq("source", filters.source);
    counted = counted.eq("source", filters.source);
  }
  if (filters.crm !== "any") {
    page = page.eq("crm_status", filters.crm);
    counted = counted.eq("crm_status", filters.crm);
  }
  const ordered = page
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(SUBMISSIONS_PAGE_SIZE + 1);
  const [rows, count] = await Promise.all([
    cursor ? ordered.or(olderThan(cursor)) : ordered,
    counted,
  ]);
  if (rows.error) {
    logger.error("admin submissions could not be read", { errorCode: rows.error.code });
    throw rows.error;
  }
  if (count.error) {
    logger.error("admin submissions could not be counted", { errorCode: count.error.code });
    throw count.error;
  }
  const hasMore = rows.data.length > SUBMISSIONS_PAGE_SIZE;
  const shownRows = hasMore ? rows.data.slice(0, SUBMISSIONS_PAGE_SIZE) : rows.data;

  // The questions of the forms on this page, so an answer shows its words and not only its key.
  const formIds = [...new Set(shownRows.flatMap((row) => (row.form_id ? [row.form_id] : [])))];
  const forms =
    formIds.length > 0 ? await supabase.from("forms").select("id, fields").in("id", formIds) : null;
  if (forms?.error) {
    logger.error("admin submission forms could not be read", { errorCode: forms.error.code });
    throw forms.error;
  }
  const { submissions, skipped } = toSubmissionViews(shownRows, toFieldLabels(forms?.data ?? []));
  if (skipped > 0) logger.warn("admin submission rows could not be read", { skipped });
  const last = submissions.at(-1);
  return {
    submissions,
    total: count.count ?? submissions.length,
    nextCursor: hasMore && last ? encodeCursor(last) : null,
    readAt: now.getTime(),
  };
}

/** The projects, forms and sources to filter by. The sources are those of the most recent submissions. */
export async function readFilterOptions(supabase: Client): Promise<FilterOptions> {
  const [projects, forms, sources] = await Promise.all([
    supabase.rpc("admin_projects").select("id, name").order("name", { ascending: true }),
    supabase.from("forms").select("id, name").order("name", { ascending: true }),
    supabase
      .from("form_submissions")
      .select("source")
      .not("source", "is", null)
      .order("created_at", { ascending: false })
      .limit(SOURCE_SAMPLE),
  ]);
  for (const result of [projects, forms, sources]) {
    if (result.error) {
      logger.error("admin lead filters could not be read", { errorCode: result.error.code });
      throw result.error;
    }
  }
  return {
    projects: (projects.data ?? []).map(({ id, name }) => ({ id, name })),
    forms: (forms.data ?? []).map(({ id, name }) => ({ id, name })),
    sources: toSources(sources.data ?? []),
  };
}

/** The numbers on the tabs: all project leads, all form submissions and the inbox leads waiting for the admin. */
export async function readLeadCounts(supabase: Client): Promise<LeadCounts> {
  const [leads, submissions, waiting] = await Promise.all([
    supabase.from("project_leads").select("id", { count: "exact", head: true }),
    supabase.from("form_submissions").select("id", { count: "exact", head: true }),
    supabase.from("lead_inbox").select("id", { count: "exact", head: true }).eq("state", "waiting"),
  ]);
  for (const result of [leads, submissions, waiting]) {
    if (result.error) {
      logger.error("admin lead counts could not be read", { errorCode: result.error.code });
      throw result.error;
    }
  }
  return {
    leads: leads.count ?? 0,
    submissions: submissions.count ?? 0,
    waiting: waiting.count ?? 0,
  };
}

/** The number of inbox leads waiting for the signed-in admin, for the sidebar (ADR-229). */
export async function readWaitingCount(supabase: Client): Promise<number> {
  const { count, error } = await supabase
    .from("lead_inbox")
    .select("id", { count: "exact", head: true })
    .eq("state", "waiting");
  if (error) {
    logger.error("the waiting inbox leads could not be counted", { errorCode: error.code });
    throw error;
  }
  return count ?? 0;
}

/**
 * The page of project leads for the signed-in user. The admin's page and "Show more" pass `withSource`; the
 * builder's never do.
 */
export async function getLeadsPage(
  filters: LeadFilters,
  options: { withSource?: boolean } = {},
): Promise<LeadsPage> {
  return readLeadsPage(await createServerSupabase(), filters, options);
}

/** A page of the Lead inbox for the signed-in admin. */
export async function getInboxPage(filters: InboxFilters): Promise<InboxPage> {
  return readInboxPage(await createServerSupabase(), filters);
}

/** The number of waiting inbox leads for the signed-in admin. */
export async function getWaitingCount(): Promise<number> {
  return readWaitingCount(await createServerSupabase());
}

/** The page of form submissions for the signed-in admin, counted from now. */
export async function getSubmissionsPage(filters: SubmissionFilters): Promise<SubmissionsPage> {
  return readSubmissionsPage(await createServerSupabase(), filters, new Date());
}

/** The tab numbers for the signed-in admin. */
export async function getLeadCounts(): Promise<LeadCounts> {
  return readLeadCounts(await createServerSupabase());
}

/** The filter choices for the signed-in admin. */
export async function getFilterOptions(): Promise<FilterOptions> {
  return readFilterOptions(await createServerSupabase());
}

/**
 * Every link from a Meta or Google lead form to a project (ADR-229 part B), newest first, for the Ad forms tab. Only
 * the super admin can read them (the table's policy); there are a handful per project at most, so there is no paging.
 */
export async function readAdForms(supabase: Client): Promise<AdFormView[]> {
  const { data, error } = await supabase
    .from("ad_lead_forms")
    .select("id, platform, form_id, project_id, label, active, created_at, projects(name)")
    .order("created_at", { ascending: false })
    .order("id", { ascending: false });
  if (error) {
    logger.error("ad forms could not be read", { errorCode: error.code });
    throw error;
  }
  const { forms, skipped } = toAdFormViews(data);
  if (skipped > 0) logger.warn("ad form rows could not be read", { skipped });
  return forms;
}

/** The ad form links for the signed-in admin. */
export async function getAdForms(): Promise<AdFormView[]> {
  return readAdForms(await createServerSupabase());
}
