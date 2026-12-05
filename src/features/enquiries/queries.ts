import "server-only";
import { z } from "zod";
import { getAccountSummary } from "@/features/auth";
import { logger } from "@/server/logger";
import { createServerSupabase } from "@/server/supabase/server";
import { mergeSent, type ReceivedEnquiry, type SentEnquiry, type SharedWithBuilder } from "./view";

/** How many sent enquiries the dashboard reads; the newest first. */
export const SENT_LIMIT = 60;

/** What the enquiry form starts with: the account's own details. The visitor can change any of them. */
export interface EnquiryContact {
  name: string;
  /** The sign-in number as digits (`919840012345`), or empty when the token has none. */
  phone: string;
  /** The verified email, or empty. */
  email: string;
}

/**
 * The signed-in visitor's name, phone and verified email, for the enquiry form to start with. The phone
 * is read from the verified token (`getClaims`), never from the browser. A read that fails gives empty
 * fields, so the form is still usable (the visitor types them).
 */
export async function getEnquiryContact(userId: string): Promise<EnquiryContact> {
  const supabase = await createServerSupabase();
  const [summary, claims] = await Promise.all([
    getAccountSummary(userId),
    supabase.auth.getClaims(),
  ]);
  const phone = claims.data?.claims.phone;
  const digits = typeof phone === "string" ? phone.replace(/\D/g, "") : "";
  return {
    name: summary.fullName ?? "",
    phone: /^[0-9]{6,15}$/.test(digits) ? digits : "",
    email: summary.email ?? "",
  };
}

const sentRowSchema = z.object({
  id: z.string(),
  created_at: z.string(),
  status: z.enum(["new", "contacted", "closed"]),
  message: z.string().nullable(),
  properties: z
    .object({ short_id: z.string(), slug: z.string(), title: z.string().nullable() })
    .nullable(),
});

const projectRowSchema = z.object({
  id: z.string(),
  kind: z.enum(["enquiry", "site_visit"]),
  visit_date: z.string().nullable(),
  status: z.enum(["new", "contacted", "closed"]),
  message: z.string().nullable(),
  created_at: z.string(),
  project_slug: z.string().nullable(),
  project_name: z.string().nullable(),
});

/**
 * The project enquiries and site visits as My enquiries draws them (ADR-225), from the rows `my_project_leads()`
 * gives. The project is a link while a visitor can still see it; otherwise the row says the home is no longer
 * listed (for customers a project is a home). A row the list cannot draw (a site visit with no date) is left out.
 */
export function toSentProjectLeads(data: readonly unknown[]): SentEnquiry[] {
  const rows: SentEnquiry[] = [];
  for (const row of data) {
    const parsed = projectRowSchema.safeParse(row);
    if (!parsed.success) continue;
    const lead = parsed.data;
    if (lead.kind === "site_visit" && !lead.visit_date) continue;
    rows.push({
      id: lead.id,
      sentAt: lead.created_at,
      status: lead.status,
      message: lead.message,
      home:
        lead.project_slug && lead.project_name
          ? { href: `/projects/${lead.project_slug}`, title: lead.project_name }
          : null,
      request:
        lead.kind === "site_visit" && lead.visit_date
          ? { kind: "site_visit", visitDate: lead.visit_date }
          : { kind: "enquiry" },
    });
  }
  return rows;
}

/**
 * The enquiries the signed-in visitor sent, newest first: about homes, and about projects (enquiries and site
 * visits, ADR-225), in one list. The home read is as the visitor and also asks for their own rows by name: the
 * database lets an owner see the enquiries on their own homes too, and those are not "sent" by them. The project
 * read is `my_project_leads()`, which gives only the caller's own. The home or project comes along when the visitor
 * can still see it; one that was sold, rented or withdrawn gives none, and the row keeps its time, status and
 * message. A failed read throws, so the account's error page shows it.
 */
export async function getSentEnquiries(
  userId: string,
): Promise<{ enquiries: SentEnquiry[]; now: number }> {
  const supabase = await createServerSupabase();
  const [{ data, error }, projects] = await Promise.all([
    supabase
      .from("enquiries")
      .select("id, created_at, status, message, properties(short_id, slug, title)")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(SENT_LIMIT),
    supabase.rpc("my_project_leads").limit(SENT_LIMIT),
  ]);
  if (error) {
    logger.error("sent enquiries could not be read", { errorCode: error.code });
    throw error;
  }
  if (projects.error) {
    logger.error("sent project leads could not be read", { errorCode: projects.error.code });
    throw projects.error;
  }
  const rows: SentEnquiry[] = [];
  for (const row of data ?? []) {
    const parsed = sentRowSchema.safeParse(row);
    if (!parsed.success) continue;
    const home = parsed.data.properties;
    rows.push({
      id: parsed.data.id,
      sentAt: parsed.data.created_at,
      status: parsed.data.status,
      message: parsed.data.message,
      home:
        home && home.title
          ? { href: `/resale-and-rent/${home.slug}-${home.short_id}`, title: home.title }
          : null,
    });
  }
  const enquiries = mergeSent(rows, toSentProjectLeads(projects.data ?? []), SENT_LIMIT);
  // The time is taken here, in the read, so the list says "2 hours ago" as of this request.
  return { enquiries, now: Date.now() };
}

/** How many received enquiries the dashboard reads; the newest first. */
export const RECEIVED_LIMIT = 60;

/** The most listings whose enquiries are read at once (an owner has far fewer). */
const OWN_LISTINGS_LIMIT = 200;

const receivedRowSchema = z.object({
  id: z.string(),
  created_at: z.string(),
  status: z.enum(["new", "contacted", "closed"]),
  name: z.string(),
  phone: z.string(),
  email: z.string().nullable(),
  message: z.string().nullable(),
  referral_kind: z.enum(["call_back", "interest"]).nullable().optional(),
  properties: z
    .object({
      short_id: z.string(),
      slug: z.string(),
      title: z.string().nullable(),
      status: z.string(),
    })
    .nullable(),
});

/**
 * The enquiries other people sent about the signed-in owner's own listings, newest first (S6-T03, FR-ACC-04).
 * The read is as the owner: the database lets them see an enquiry when it is about a listing they own, and
 * also when they sent it themselves, so the owner's own listings are asked for first (`my_properties()`
 * returns only theirs) and only those are read. A failed read throws, so the account's error page shows it.
 */
export async function getReceivedEnquiries(): Promise<{
  enquiries: ReceivedEnquiry[];
  now: number;
}> {
  const supabase = await createServerSupabase();
  const own = await supabase
    .rpc("my_properties")
    .select("id")
    .neq("status", "draft")
    .limit(OWN_LISTINGS_LIMIT);
  if (own.error) {
    logger.error("the owner's listings could not be read for their enquiries", {
      errorCode: own.error.code,
    });
    throw own.error;
  }
  const ids = own.data.map((row) => row.id);
  if (ids.length === 0) return { enquiries: [], now: Date.now() };

  const { data, error } = await supabase
    .from("enquiries")
    .select(
      "id, created_at, status, name, phone, email, message, referral_kind, properties(short_id, slug, title, status)",
    )
    .in("property_id", ids)
    .order("created_at", { ascending: false })
    .limit(RECEIVED_LIMIT);
  if (error) {
    logger.error("received enquiries could not be read", { errorCode: error.code });
    throw error;
  }
  const rows: ReceivedEnquiry[] = [];
  for (const row of data ?? []) {
    const parsed = receivedRowSchema.safeParse(row);
    if (!parsed.success) continue;
    const home = parsed.data.properties;
    rows.push({
      id: parsed.data.id,
      receivedAt: parsed.data.created_at,
      status: parsed.data.status,
      name: parsed.data.name,
      phone: parsed.data.phone,
      email: parsed.data.email,
      message: parsed.data.message,
      referral: parsed.data.referral_kind ?? null,
      home: home
        ? {
            title: home.title,
            href:
              home.status === "approved" ? `/resale-and-rent/${home.slug}-${home.short_id}` : null,
          }
        : null,
    });
  }
  // The time is taken here, in the read, so the list says "2 hours ago" as of this request.
  return { enquiries: rows, now: Date.now() };
}

/** How many enquiries the signed-in owner has received, and how many of them nobody has moved yet. */
export interface ReceivedCounts {
  total: number;
  fresh: number;
}

/**
 * The numbers on the Enquiries received tab (S6-T03): all received and the New ones, counted by the database
 * for the owner's own listings (read the same way as the list). An owner with no listings has none. A failed
 * read throws, so the account's error page shows it.
 */
export async function countReceivedEnquiries(): Promise<ReceivedCounts> {
  const supabase = await createServerSupabase();
  const own = await supabase
    .rpc("my_properties")
    .select("id")
    .neq("status", "draft")
    .limit(OWN_LISTINGS_LIMIT);
  if (own.error) {
    logger.error("the owner's listings could not be read to count their enquiries", {
      errorCode: own.error.code,
    });
    throw own.error;
  }
  const ids = own.data.map((row) => row.id);
  if (ids.length === 0) return { total: 0, fresh: 0 };
  const [all, fresh] = await Promise.all([
    supabase.from("enquiries").select("id", { count: "exact", head: true }).in("property_id", ids),
    supabase
      .from("enquiries")
      .select("id", { count: "exact", head: true })
      .in("property_id", ids)
      .eq("status", "new"),
  ]);
  const failure = all.error ?? fresh.error;
  if (failure) {
    logger.error("received enquiries could not be counted", { errorCode: failure.code });
    throw failure;
  }
  return { total: all.count ?? 0, fresh: fresh.count ?? 0 };
}

/**
 * How many enquiries the visitor sent (the number on the My enquiries tab): about homes, asked for by their own id
 * like the list is, and about projects (ADR-225). A failed read throws, so the account's error page shows it.
 */
export async function countSentEnquiries(userId: string): Promise<number> {
  const supabase = await createServerSupabase();
  const [homes, projects] = await Promise.all([
    supabase.from("enquiries").select("id", { count: "exact", head: true }).eq("user_id", userId),
    supabase.rpc("my_project_leads", undefined, { count: "exact", head: true }),
  ]);
  const failure = homes.error ?? projects.error;
  if (failure) {
    logger.error("sent enquiries could not be counted", { errorCode: failure.code });
    throw failure;
  }
  return (homes.count ?? 0) + (projects.count ?? 0);
}

/** How long a home enquiry blocks another about the same home (`submit_enquiry`, DEC-26: one per home per 24 hours). */
const HOME_REPEAT_MS = 24 * 60 * 60 * 1000;

/**
 * Whether the signed-in visitor sent an enquiry about this home in the last 24 hours, so the home page shows its
 * "sent" confirmation after a refresh instead of a form the database would refuse (ADR-225). Once the day is over
 * the form comes back, which is the way to send another. A failed read answers false (the form; the database still
 * refuses a repeat).
 */
export async function hasRecentHomeEnquiry(userId: string, shortId: string): Promise<boolean> {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase
    .from("enquiries")
    .select("id, properties!inner(short_id)")
    .eq("user_id", userId)
    .eq("properties.short_id", shortId)
    .gt("created_at", new Date(Date.now() - HOME_REPEAT_MS).toISOString())
    .limit(1);
  if (error) {
    logger.warn("the visitor's earlier enquiry could not be read, the home shows the form", {
      errorCode: error.code,
    });
    return false;
  }
  return data.length > 0;
}

const shareRowSchema = z.object({
  id: z.string(),
  target_kind: z.enum(["home", "project"]),
  target_key: z.string(),
  target_slug: z.string(),
  target_name: z.string(),
  live: z.boolean().nullable(),
  created_at: z.string(),
});

/** The shares as My enquiries draws them (ADR-226); a row it cannot read is left out. */
export function toSharedWithBuilder(data: readonly unknown[]): SharedWithBuilder[] {
  const rows: SharedWithBuilder[] = [];
  for (const row of data) {
    const parsed = shareRowSchema.safeParse(row);
    if (!parsed.success) continue;
    const share = parsed.data;
    rows.push({
      id: share.id,
      homeName: share.target_name,
      sharedAt: share.created_at,
    });
  }
  return rows;
}

/**
 * The times the admin shared the signed-in customer with a builder or agent (ADR-226), newest first, through
 * `my_interest_shares()`, which gives only the caller's own. A failed read gives none and is logged: the line is a
 * courtesy, and the enquiries above it must still show.
 */
export async function getSharedWithBuilder(): Promise<SharedWithBuilder[]> {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("my_interest_shares");
  if (error) {
    logger.error("buyer interest shares could not be read", { errorCode: error.code });
    return [];
  }
  return toSharedWithBuilder(data ?? []);
}
