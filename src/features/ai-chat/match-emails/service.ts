import "server-only";
import { createTranslator } from "next-intl";
import { z } from "zod";
import { PROPERTY_TYPES } from "@/config/search-options";
import { projectPath } from "@/features/projects";
import { propertyPath } from "@/features/property";
import { DEFAULT_VIEW, type SearchParams } from "@/features/search";
import messages from "@/i18n/messages/en.json";
import type { Translate } from "@/lib/format";
import { publicEnv } from "@/lib/public-env";
import { env } from "@/server/env";
import { logger } from "@/server/logger";
import { chooseMailSender } from "@/server/mail";
import { reportError } from "@/server/observability";
import { readRequestId } from "@/server/request-id";
import { createAdminSupabase } from "@/server/supabase/admin.server";
import { cityFilterOf } from "../city-filter";
import { readKinds } from "../tools/kind-reads";
import { projectsForHomeSearch } from "../tools/listing-projects";
import { projectPrices } from "../tools/project-facts";
import type { ToolContext } from "../tools/types";
import { cleanOptionalLine } from "../tools/untrusted";
import { readHomes } from "../tools/zone-search";
import { runMatchEmails, type MatchEmailsJobDeps } from "./job";
import { matchEmailsEnabled } from "./switches";
import {
  homePriceText,
  searchKinds,
  searchPlaces,
  type MatchCandidate,
  type MatchNeeds,
  type MatchRecipient,
} from "./matching";
import { readStopToken } from "./token";

/**
 * The service-role side of the match emails (ADR-250), on the allow-list of `docs/engineering/security.md`:
 *
 * - `/api/internal/match-emails`: the nightly job, called by the database's scheduled job with the token in
 *   `internal_cron_tokens` (`match_emails`). It reads the opted-in buyers through `match_email_recipients()`, the only
 *   reader of their rows and addresses, searches as a guest would (only approved, published listings, public columns),
 *   and sends through the site's mail sender (Resend; on dev and staging only to the test list, ADR-181).
 * - `/api/match-emails/stop`: the one-click stop link. Its signature is checked first; then `match_emails_stop()` turns
 *   the emails off. It works whatever the switches say, so a stop always stops.
 *
 * Logs hold counts only: never an address, a need, a listing or a token (R-BE-10).
 */

const TOKEN_NAME = "match_emails";
const translate = createTranslator({ locale: "en", messages }) as unknown as Translate;
const NO_STORE = { "Cache-Control": "no-store" };

const kindSchema = z.string().transform((kind) => PROPERTY_TYPES.find((type) => type === kind));

const recipientSchema = z.object({
  user_id: z.uuid(),
  email: z.email(),
  areas: z.array(z.string()).nullable(),
  city: z.string().nullable(),
  kinds: z.array(kindSchema).nullable(),
  bedrooms: z.number().int().nullable(),
  budget_min: z.number().nullable(),
  budget_max: z.number().nullable(),
  deal: z.enum(["sale", "rent"]).nullable().catch(null),
  status: z.string().nullable(),
  leave_out: z.array(z.string()).nullable(),
  since: z.string(),
});

/** A row of `match_email_recipients()`, or null when it does not fit (it is then skipped). */
export function recipientFromRow(row: unknown): MatchRecipient | null {
  const parsed = recipientSchema.safeParse(row);
  if (!parsed.success) return null;
  const data = parsed.data;
  return {
    userId: data.user_id,
    email: data.email,
    needs: {
      areas: data.areas ?? [],
      city: data.city,
      kinds: (data.kinds ?? []).filter((kind) => kind !== undefined),
      bedrooms: data.bedrooms,
      budgetMin: data.budget_min,
      budgetMax: data.budget_max,
      deal: data.deal,
      status: data.status,
    },
    leaveOut: data.leave_out ?? [],
    since: data.since,
  };
}

/** The guest's view of the search: no person, the site's own words for prices. */
const GUEST: ToolContext = { signedIn: false, translate, locale: "en" };
/** The newest homes one read gives (the guest read's own cap). */
const HOMES_PER_READ = 10;

function homeParams(needs: MatchNeeds, locality: string | null): SearchParams {
  return {
    sort: "newest",
    show: HOMES_PER_READ,
    view: DEFAULT_VIEW,
    ...(needs.deal === null ? {} : { listingType: needs.deal }),
    ...(needs.bedrooms === null ? {} : { bhk: needs.bedrooms }),
    ...(needs.budgetMin === null ? {} : { minPrice: needs.budgetMin }),
    ...(needs.budgetMax === null ? {} : { maxPrice: needs.budgetMax }),
    ...(locality === null ? {} : { locality }),
  };
}

async function homeCandidates(
  needs: MatchNeeds,
  locality: string | null,
): Promise<MatchCandidate[] | null> {
  const city = cityFilterOf(needs.city);
  const result = await readKinds(
    (params) => readHomes(params, city === null ? { guest: true } : { guest: true, city }),
    homeParams(needs, locality),
    searchKinds(needs),
  );
  if (result.status !== "ok") return null;
  return result.homes.map((home) => ({
    key: `home:${home.short_id}`,
    listedAt: home.published_at,
    title: cleanOptionalLine(home.title) ?? home.short_id,
    place: cleanOptionalLine(home.locality ?? home.city),
    priceText: homePriceText(translate, home.listing_type, home.price),
    path: propertyPath(home.slug, home.short_id),
  }));
}

async function projectCandidates(
  needs: MatchNeeds,
  locality: string | null,
  liveSince: (slugs: readonly string[]) => Promise<Map<string, string | null>>,
): Promise<MatchCandidate[] | null> {
  const listed = await projectsForHomeSearch(
    {
      listingType: needs.deal,
      propertyTypes: searchKinds(needs),
      bhk: needs.bedrooms,
      minPrice: needs.budgetMin,
      maxPrice: needs.budgetMax,
      city: needs.city,
      locality,
      keyword: null,
      label: null,
      sort: null,
    },
    GUEST,
  );
  if (listed === null) return null;
  const projects = listed.projects.filter(
    (project) => needs.status === null || project.status === needs.status,
  );
  if (projects.length === 0) return [];
  const since = await liveSince(projects.map((project) => project.slug));
  return projects.map((project) => ({
    key: `project:${project.slug}`,
    listedAt: since.get(project.slug) ?? null,
    title: cleanOptionalLine(project.name) ?? project.slug,
    place: cleanOptionalLine(project.locality),
    priceText: projectPrices(project, GUEST, listed.primeRules).priceText,
    path: projectPath(project.slug),
  }));
}

function realJobDeps(requestId: string): MatchEmailsJobDeps {
  const client = createAdminSupabase(requestId);
  const log = logger.child({ requestId, route: "match-emails" });
  /** When each live project was approved: the day it went live (projects keep no publish time of their own). */
  const liveSince = async (slugs: readonly string[]) => {
    const { data, error } = await client
      .from("projects")
      .select("slug, moderated_at")
      .in("slug", [...slugs])
      .eq("moderation", "approved")
      .eq("published", true);
    if (error) throw new Error("project times could not be read");
    return new Map(data.map((row) => [row.slug, row.moderated_at]));
  };
  const sender = chooseMailSender(
    {
      APP_ENV: env.APP_ENV,
      RESEND_API_KEY: env.RESEND_API_KEY,
      MAIL_FROM: env.MAIL_FROM,
      MAIL_REPLY_TO: env.MAIL_REPLY_TO,
      MAIL_DEV_ALLOWLIST: env.MAIL_DEV_ALLOWLIST,
    },
    { onSkip: () => log.info("match email skipped: the address is not on the test list") },
  );
  return {
    async readToken() {
      const { data, error } = await client
        .from("internal_cron_tokens")
        .select("token")
        .eq("name", TOKEN_NAME)
        .maybeSingle();
      if (error) throw new Error("the job token could not be read");
      return data?.token ?? null;
    },
    enabled: matchEmailsEnabled(),
    stopSecret: env.RATE_LIMIT_HMAC_SECRET,
    siteUrl: publicEnv.NEXT_PUBLIC_SITE_URL,
    translate,
    async recipients(after, limit) {
      const { data, error } = await client.rpc(
        "match_email_recipients",
        after === null ? { p_limit: limit } : { p_after: after, p_limit: limit },
      );
      if (error) throw new Error("the recipients could not be read");
      const rows = data ?? [];
      const recipients = rows.flatMap((row) => {
        const recipient = recipientFromRow(row);
        return recipient === null ? [] : [recipient];
      });
      if (recipients.length < rows.length) {
        log.warn("match email rows skipped, they do not fit", {
          skipped: rows.length - recipients.length,
        });
      }
      return { recipients, rows: rows.length, last: rows.at(-1)?.user_id ?? null };
    },
    async candidates(needs) {
      const reads = await Promise.all(
        searchPlaces(needs).flatMap((locality) => [
          homeCandidates(needs, locality),
          projectCandidates(needs, locality, liveSince),
        ]),
      );
      if (reads.some((read) => read === null)) return null;
      return reads.flatMap((read) => read ?? []);
    },
    send: (message) => sender.send(message),
    async markSent(userId) {
      const { error } = await client.rpc("match_emails_sent", { p_user_id: userId });
      if (error) throw new Error("the email time could not be kept");
    },
  };
}

/** `POST /api/internal/match-emails`: a wrong or missing token gets a plain 401; a good call gets the counts. */
export async function handleMatchEmails(request: Request): Promise<Response> {
  const requestId = readRequestId(request.headers) ?? crypto.randomUUID();
  const log = logger.child({ requestId, route: "match-emails" });
  try {
    const result = await runMatchEmails(
      realJobDeps(requestId),
      request.headers.get("x-cron-token"),
    );
    if (!result.allowed) {
      log.warn("match emails refused: token missing or wrong");
      return Response.json({ error: "unauthorized" }, { status: 401, headers: NO_STORE });
    }
    if (result.off) {
      log.info("match emails off: nothing sent");
      return Response.json({ off: true }, { headers: NO_STORE });
    }
    const counts = {
      buyers: result.buyers,
      sent: result.sent,
      nothingNew: result.nothingNew,
      noPlace: result.noPlace,
      failed: result.failed,
    };
    log.info("match emails done", counts);
    return Response.json(counts, { headers: NO_STORE });
  } catch (error) {
    log.error("match emails failed", { error });
    await reportError(error, { source: "handler", requestId, route: "match-emails" });
    return Response.json({ error: "failed" }, { status: 500, headers: NO_STORE });
  }
}

/** Where the stop link sends the browser: the page that says it worked, or the one that says the link did not. */
export const STOPPED_PATH = "/match-emails/stopped";
export const NOT_STOPPED_PATH = "/match-emails/not-stopped";

/** Turns the emails off for a signed stop link; true when the link was good (whether or not they were still on). */
export async function stopForToken(token: unknown, requestId: string): Promise<boolean> {
  const userId = readStopToken(token, env.RATE_LIMIT_HMAC_SECRET);
  if (userId === null) return false;
  const { error } = await createAdminSupabase(requestId).rpc("match_emails_stop", {
    p_user_id: userId,
  });
  if (error) throw new Error("the emails could not be stopped");
  return true;
}

/**
 * `GET /api/match-emails/stop?token=…` (the link in the email) and `POST` (the mail app's own Unsubscribe, RFC 8058).
 * The token is the only thing read; no cookie, no session. A GET is sent on to the page that says what happened; a
 * POST gets a bare status. Logs say only whether a link worked.
 */
export async function handleStopMatchEmails(request: Request): Promise<Response> {
  const requestId = readRequestId(request.headers) ?? crypto.randomUUID();
  const log = logger.child({ requestId, route: "match-emails-stop" });
  const token = new URL(request.url).searchParams.get("token");
  const back = (path: string) =>
    new Response(null, {
      status: 303,
      headers: { Location: new URL(path, publicEnv.NEXT_PUBLIC_SITE_URL).toString(), ...NO_STORE },
    });
  try {
    const stopped = await stopForToken(token, requestId);
    log.info("match emails stop link", { valid: stopped });
    if (request.method === "POST") {
      return Response.json(stopped ? { stopped: true } : { error: "invalid" }, {
        status: stopped ? 200 : 400,
        headers: NO_STORE,
      });
    }
    return back(stopped ? STOPPED_PATH : NOT_STOPPED_PATH);
  } catch (error) {
    log.error("match emails stop failed", { error });
    await reportError(error, { source: "handler", requestId, route: "match-emails-stop" });
    return request.method === "POST"
      ? Response.json({ error: "failed" }, { status: 500, headers: NO_STORE })
      : back(NOT_STOPPED_PATH);
  }
}
