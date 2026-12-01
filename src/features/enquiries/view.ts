import { formatListedAgo, type Translate } from "@/lib/format";

/** The status as the database keeps it (`enquiries.status`). */
export type EnquiryStatus = "new" | "contacted" | "closed";

/** The status as the sender's list shows it: an enquiry nobody has moved yet is "waiting for the owner". */
export type SentStatus = "waitingForOwner" | "contacted" | "closed";

export function sentStatusOf(status: EnquiryStatus): SentStatus {
  return status === "new" ? "waitingForOwner" : status;
}

const MS_PER_MINUTE = 60_000;
const MINUTES_PER_HOUR = 60;
const HOURS_PER_DAY = 24;

/**
 * How long ago an enquiry was sent, as the list says it: "just now", "5 minutes ago", "2 hours ago",
 * then days, months and years as the cards do. A time that is not a date, or is a little in the
 * future (a clock slightly ahead), is "just now" or empty, never a negative number.
 */
export function formatSentAgo(translate: Translate, sentAt: string, now: number): string {
  const then = Date.parse(sentAt);
  if (Number.isNaN(then)) return "";
  const minutes = Math.floor(Math.max(0, now - then) / MS_PER_MINUTE);
  if (minutes < 1) return translate("enquiries.list.justNow");
  if (minutes < MINUTES_PER_HOUR) return translate("enquiries.list.minutesAgo", { count: minutes });
  const hours = Math.floor(minutes / MINUTES_PER_HOUR);
  if (hours < HOURS_PER_DAY) return translate("enquiries.list.hoursAgo", { count: hours });
  return formatListedAgo(translate, Math.floor(hours / HOURS_PER_DAY));
}

/** What a project's lead asked for (ADR-225): an enquiry, or a site visit on a day (`YYYY-MM-DD`). */
export type SentProjectRequest = { kind: "enquiry" } | { kind: "site_visit"; visitDate: string };

/**
 * One enquiry in the sender's list, ready to draw. `home` is the home or project it was about (for customers a
 * project is a home), null when it is no longer listed. `request` is there only for a project's enquiry or site
 * visit (ADR-225).
 */
export type SentEnquiry = {
  id: string;
  sentAt: string;
  status: EnquiryStatus;
  message: string | null;
  home: { href: string; title: string } | null;
  request?: SentProjectRequest;
};

/**
 * The home enquiries and the project enquiries and site visits in one list, newest first, at most `limit` (each part
 * is already read newest first and at most `limit`). Two sent at the same moment keep a fixed order (by id), so the
 * list does not jump between requests. A time that is not a date goes last.
 */
export function mergeSent(
  homes: readonly SentEnquiry[],
  projects: readonly SentEnquiry[],
  limit: number,
): SentEnquiry[] {
  const at = (row: SentEnquiry) => {
    const time = Date.parse(row.sentAt);
    return Number.isNaN(time) ? Number.NEGATIVE_INFINITY : time;
  };
  return [...homes, ...projects]
    .sort(
      (first, second) =>
        at(second) - at(first) || (first.id < second.id ? 1 : first.id > second.id ? -1 : 0),
    )
    .slice(0, limit);
}

/**
 * One enquiry on the owner's own listing, ready to draw (S6-T03). The sender's details are the ones typed on
 * the enquiry form. `home.href` is the home's public page, or null when it is no longer Live (in review, sold,
 * rented), because that page is not open to anyone then.
 */
export type ReceivedEnquiry = {
  id: string;
  receivedAt: string;
  status: EnquiryStatus;
  name: string;
  phone: string;
  email: string | null;
  message: string | null;
  home: { title: string | null; href: string | null } | null;
  /** A customer the admin shared with this listing's agent ("Referred by findsprop", ADR-226), with why; else null. */
  referral: "call_back" | "interest" | null;
};

/**
 * A time the admin shared the customer with the builder or agent of a home (ADR-226), for the line in My enquiries:
 * "Your details were shared with the builder of {home} on {date}."
 */
export type SharedWithBuilder = {
  id: string;
  homeName: string;
  sharedAt: string;
};
