import "server-only";
import { z } from "zod";

/**
 * Server-side configuration, validated once when this module is first imported. A missing or
 * malformed value stops the build or the boot with a message that lists variable NAMES only.
 *
 * Layout rule (checked by scripts/check-env.mjs): one variable per line.
 * Provider keys are optional until the stage that needs them; flags are off by default.
 */
const flag = z
  .enum(["0", "1", "true", "false"])
  .default("0")
  .transform((value) => value === "1" || value === "true");

const serverEnvSchema = z.object({
  APP_ENV: z.enum(["local", "dev", "staging", "production"]).default("local"),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1).optional(),
  SEND_SMS_HOOK_SECRET: z.string().min(1).optional(),
  SMS_PROVIDER: z.enum(["ping4sms", "msg91"]).optional(),
  PING4SMS_API_KEY: z.string().min(1).optional(),
  PING4SMS_SENDER_ID: z.string().min(1).optional(),
  PING4SMS_TEMPLATE_ID: z.string().min(1).optional(),
  PING4SMS_ROUTE: z.string().min(1).optional(),
  PING4SMS_MESSAGE: z.string().min(1).optional(),
  MSG91_AUTH_KEY: z.string().min(1).optional(),
  MSG91_TEMPLATE_ID: z.string().min(1).optional(),
  MSG91_SENDER_ID: z.string().min(1).optional(),
  /** Resend, for enquiry mail (ADR-181). Without a key no mail is sent, in any environment. */
  RESEND_API_KEY: z.string().min(1).optional(),
  /** The sender address; its domain must be verified in Resend. */
  MAIL_FROM: z.email().default("no-reply@findsprop.com"),
  /** Where a reply to a notification mail goes. */
  MAIL_REPLY_TO: z.email().default("support@findsprop.com"),
  /** Addresses (or `@domain` entries), comma separated, that dev and staging may mail. Production ignores it. */
  MAIL_DEV_ALLOWLIST: z.string().optional(),
  OLA_MAPS_API_KEY: z.string().min(1).optional(),
  /** The manual kill switch for place search (ADR-131): 1 and every lookup says "off" without calling the provider. */
  PLACES_DISABLED: flag,
  RATE_LIMIT_HMAC_SECRET: z.string().min(32).optional(),
  /** The key typed into each Google Ads lead form's webhook settings (ADR-229). Unset: the Google lead webhook answers 503. */
  GOOGLE_LEADS_WEBHOOK_KEY: z.string().min(16).optional(),
  /** The Meta app's secret: checks each lead notice's signature and makes the Graph appsecret_proof (ADR-229). */
  META_APP_SECRET: z.string().min(16).optional(),
  /** The token typed into the Meta app's webhook settings, for Meta's one-time check (ADR-229). */
  META_LEADS_VERIFY_TOKEN: z.string().min(16).optional(),
  /** The Business Manager system user's token that reads leads from the Graph API (ADR-229). */
  META_LEADS_ACCESS_TOKEN: z.string().min(20).optional(),
  /** The Conversions API token from Events Manager (ADR-245). Server secret. Unset: the server sends no events to Meta. */
  META_CAPI_ACCESS_TOKEN: z.string().min(20).optional(),
  /** Optional. Events Manager's Test events code; while set, server events show there. Remove it after testing. */
  META_CAPI_TEST_EVENT_CODE: z
    .string()
    .regex(/^[A-Za-z0-9]{4,32}$/)
    .optional(),
  SENTRY_DSN: z.url().optional(),
  SENTRY_AUTH_TOKEN: z.string().min(1).optional(),
  VERCEL_GIT_COMMIT_SHA: z.string().min(1).optional(),
  AI_PROVIDER: z.enum(["fake", "openai", "gemini"]).optional(),
  AI_MODEL: z.string().min(1).optional(),
  OPENAI_API_KEY: z.string().min(1).optional(),
  /** Optional. The OpenAI reasoning level; unset sends no reasoning field (the model's own default). */
  AI_REASONING_EFFORT: z
    .enum(["none", "minimal", "low", "medium", "high", "xhigh", "max"])
    .optional(),
  /** How much the chat leaves to the model (owner, 29 Nov 2026): weak (Luna kind, unset), moderate (Sol kind), high. */
  AI_MODEL_CAPACITY: z.enum(["weak", "moderate", "high"]).optional(),
  FLAG_AI_SEARCH: flag,
  /** AI place search (ADR-142): the chat finds homes near a place. Needs FLAG_AI_SEARCH too; off by default. */
  FLAG_AI_PLACE_SEARCH: flag,
  /** "What is near this home or project" in the chat (ADR-222): Ola Maps Text Search. Needs FLAG_AI_SEARCH; off by default. */
  FLAG_AI_NEARBY_PLACES: flag,
  FLAG_MAP_VIEW: flag,
  FLAG_PG_LISTINGS: flag,
  /** Customer email: the sign-in email step, the dashboard prompt and the post-property gate. Off until an email provider is set up. */
  FLAG_CUSTOMER_EMAIL: flag,
  /** The AI chat's web search on the trusted sites (ADR-218): paid per search, needs AI_PROVIDER=openai; off by default. */
  FLAG_AI_WEB_SEARCH: flag,
  /** Buyer interest (ADR-226): quiet points, the opt-in, the notice and the admin page. Off until the privacy text is approved. */
  FLAG_BUYER_INTEREST: flag,
  /** AI chat buyer memory (ADR-249): with consent, the chat remembers a signed-in buyer's needs. Off until the privacy text is approved. */
  FLAG_AI_BUYER_MEMORY: flag,
  /** AI chat match emails (ADR-250): opted-in remembered buyers get a daily email of new matches. Needs FLAG_AI_BUYER_MEMORY and FLAG_CUSTOMER_EMAIL; off until the words are approved. */
  FLAG_AI_MATCH_EMAILS: flag,
  /** Builder AI fill-in (ADR-257): "Paste your details" on the new project page. Paid per use; off until the owner turns it on and approves the consent wording. */
  FLAG_BUILDER_AI: flag,
  /** Explore in 3D (ADR-235): the /explore page and its "See in 3D" links. Off: no page, no link, the site as before. */
  FLAG_EXPLORE_3D: flag,
  DESIGN_LAB: flag,
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

export function parseServerEnv(source: Record<string, string | undefined>): ServerEnv {
  const cleaned = Object.fromEntries(
    Object.entries(source).map(([key, value]) => [key, value === "" ? undefined : value]),
  );
  const parsed = serverEnvSchema.safeParse(cleaned);
  if (!parsed.success) {
    const names = [...new Set(parsed.error.issues.map((issue) => String(issue.path[0] ?? "?")))];
    // Names only: never print the values.
    throw new Error(`Invalid server environment variables: ${names.join(", ")}`);
  }
  return parsed.data;
}

export const env: ServerEnv = parseServerEnv(process.env);

/**
 * The Design Lab (ADR-020) is for development and review. It needs DESIGN_LAB=1 and is never
 * served by a production deployment, whatever the flag says.
 */
export function isDesignLabEnabled(settings: Pick<ServerEnv, "DESIGN_LAB" | "APP_ENV">): boolean {
  return settings.DESIGN_LAB && settings.APP_ENV !== "production";
}

export const designLabEnabled: boolean = isDesignLabEnabled(env);

/** True in a production build (`next build` then `next start`, on Vercel or in CI); false under `next dev`. */
export const productionBuild: boolean = process.env.NODE_ENV === "production";
