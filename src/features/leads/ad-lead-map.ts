import { z } from "zod";
import { normaliseIndianMobile } from "@/lib/phone";

/**
 * Ad leads from Meta and Google (ADR-229 part B): what a webhook hands to `record_ad_lead`. Pure functions, so the
 * Google and Meta handlers share them and the tests need no network.
 */
export type AdPlatform = "meta" | "google";

export interface AdLead {
  platform: AdPlatform;
  leadId: string;
  formId: string | null;
  campaign: string | null;
  name: string | null;
  /** 91 and the ten digits, or null when the number is not an Indian mobile. */
  phone: string | null;
  email: string | null;
  /** The form's other answers, one "question: answer" per line (owner, 1 Dec 2026: the builder sees them). */
  message: string | null;
  isTest: boolean;
}

/** One answer on an ad form, in the platform's words. `role` is set when the answer is the name, phone or email. */
export interface AdAnswer {
  role: "full_name" | "first_name" | "last_name" | "phone" | "email" | "skip" | null;
  label: string;
  value: string;
}

const MESSAGE_LIMIT = 1000;

/** "+91 98765 43210", "919876543210" or "09876543210" becomes "919876543210"; anything else null. */
export function adLeadPhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const e164 = normaliseIndianMobile(raw);
  return e164 ? e164.slice(1) : null;
}

/** "CITY" or "preferred_budget" becomes "City" or "Preferred budget", for a question with no label of its own. */
export function questionLabel(key: string): string {
  const words = key
    .replace(/[_\s]+/g, " ")
    .trim()
    .toLowerCase();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : "Answer";
}

/** Turns a form's answers into the lead's name, phone, email and message. Empty answers are left out. */
export function adLeadFields(
  answers: readonly AdAnswer[],
): Pick<AdLead, "name" | "phone" | "email" | "message"> {
  const first = (role: AdAnswer["role"]) =>
    answers.find((answer) => answer.role === role && answer.value.trim())?.value.trim() ?? null;
  const fullName =
    first("full_name") ??
    ([first("first_name"), first("last_name")].filter(Boolean).join(" ") || null);
  const lines = answers
    .filter((answer) => answer.role === null && answer.value.trim())
    .map((answer) => `${answer.label.trim()}: ${answer.value.trim()}`);
  const message = lines.join("\n").slice(0, MESSAGE_LIMIT).trim();
  return {
    name: fullName,
    phone: adLeadPhone(first("phone")),
    email: first("email"),
    message: message || null,
  };
}

// --------------------------------------------------------------------------------------------- Google lead forms

/**
 * Google's webhook body (developers.google.com/google-ads/webhook/docs/implementation). Unknown fields are dropped, as
 * Google asks. `form_id` and `campaign_id` are 8-byte integers, so they are read from the raw text as strings before
 * parsing (a JavaScript number would round them).
 */
const googleBodySchema = z.object({
  lead_id: z.string().trim().min(1).max(200),
  form_id: z.string().max(40).optional(),
  campaign_id: z.string().max(40).optional(),
  google_key: z.string().max(500).optional(),
  is_test: z.boolean().optional(),
  user_column_data: z
    .array(
      z.object({
        column_id: z.string().max(100).optional(),
        column_name: z.string().max(300).optional(),
        string_value: z.string().max(2000).optional(),
      }),
    )
    .max(100)
    .default([]),
});

const LONG_NUMBERS = /"(form_id|campaign_id|adgroup_id|creative_id|asset_group_id)"\s*:\s*(-?\d+)/g;

const GOOGLE_ROLES: Record<string, AdAnswer["role"]> = {
  FULL_NAME: "full_name",
  FIRST_NAME: "first_name",
  LAST_NAME: "last_name",
  PHONE_NUMBER: "phone",
  EMAIL: "email",
  PHONE_NUMBER_VERIFIED: "skip",
};

export type GoogleLeadParse = { ok: true; key: string | null; lead: AdLead } | { ok: false };

/** Reads Google's raw webhook body. A body that is not the expected shape is `{ ok: false }` (answered 400). */
export function parseGoogleLead(rawBody: string): GoogleLeadParse {
  let json: unknown;
  try {
    json = JSON.parse(rawBody.replace(LONG_NUMBERS, '"$1":"$2"'));
  } catch {
    return { ok: false };
  }
  const parsed = googleBodySchema.safeParse(json);
  if (!parsed.success) return { ok: false };
  const body = parsed.data;
  const answers: AdAnswer[] = body.user_column_data.map((column) => {
    const id = column.column_id?.trim().toUpperCase() ?? "";
    return {
      role: GOOGLE_ROLES[id] ?? null,
      label: column.column_name?.trim() || questionLabel(id),
      value: column.string_value ?? "",
    };
  });
  // A work phone or email stands in only when the form has no personal one.
  const fields = adLeadFields(answers);
  const work = (columnId: string) =>
    body.user_column_data.find((column) => column.column_id?.toUpperCase() === columnId)
      ?.string_value;
  return {
    ok: true,
    key: body.google_key ?? null,
    lead: {
      platform: "google",
      leadId: body.lead_id,
      formId: body.form_id ?? null,
      campaign: body.campaign_id ?? null,
      ...fields,
      phone: fields.phone ?? adLeadPhone(work("WORK_PHONE")),
      email: fields.email ?? (work("WORK_EMAIL")?.trim() || null),
      // Google: no field, or false, is a real lead.
      isTest: body.is_test === true,
    },
  };
}

// --------------------------------------------------------------------------------------------- Meta Lead Ads

/** One `leadgen` change in Meta's webhook body: the ids only (the answers are read from the Graph API). */
export interface MetaLeadNotice {
  leadId: string;
  formId: string | null;
  adId: string | null;
}

const metaBodySchema = z.object({
  object: z.string(),
  entry: z
    .array(
      z.object({
        changes: z
          .array(
            z.object({
              field: z.string(),
              value: z
                .object({
                  leadgen_id: z.string().max(40).optional(),
                  form_id: z.string().max(40).optional(),
                  ad_id: z.string().max(40).optional(),
                })
                .optional(),
            }),
          )
          .max(100)
          .default([]),
      }),
    )
    .max(100)
    .default([]),
});

const META_LONG_IDS = /"(id|leadgen_id|form_id|ad_id|adgroup_id|page_id)"\s*:\s*(\d+)/g;

/**
 * Reads Meta's webhook body (`object: "page"`, `entry[].changes[]` with `field: "leadgen"`). Other fields and objects
 * are ignored. Null when the body is not readable at all; an empty list when it holds no lead.
 */
export function parseMetaNotices(rawBody: string): MetaLeadNotice[] | null {
  let json: unknown;
  try {
    json = JSON.parse(rawBody.replace(META_LONG_IDS, '"$1":"$2"'));
  } catch {
    return null;
  }
  const parsed = metaBodySchema.safeParse(json);
  if (!parsed.success) return null;
  if (parsed.data.object !== "page") return [];
  return parsed.data.entry.flatMap((entry) =>
    entry.changes.flatMap((change) => {
      const leadId = change.value?.leadgen_id?.trim();
      if (change.field !== "leadgen" || !leadId) return [];
      return [
        {
          leadId,
          formId: change.value?.form_id?.trim() || null,
          adId: change.value?.ad_id?.trim() || null,
        },
      ];
    }),
  );
}

const META_ROLES: Record<string, AdAnswer["role"]> = {
  full_name: "full_name",
  first_name: "first_name",
  last_name: "last_name",
  phone_number: "phone",
  phone: "phone",
  email: "email",
};

/** The lead as the Graph API gave it (see `server/meta-leads`), in the shape this module needs. */
export interface MetaLeadAnswers {
  id: string;
  adId: string | null;
  formId: string | null;
  campaignName: string | null;
  isOrganic: boolean | null;
  fields: readonly { name: string; values: readonly string[] }[];
}

/**
 * Turns a Meta lead into an inbox lead. Meta has no test flag: a lead from the Lead Ads testing tool is "not
 * associated with any ads" (Meta's testing guide), so a lead with no ad that Meta does not call organic is a test.
 */
export function metaLeadToAdLead(lead: MetaLeadAnswers, notice: MetaLeadNotice): AdLead {
  const answers: AdAnswer[] = lead.fields.map((field) => ({
    role: META_ROLES[field.name.trim().toLowerCase()] ?? null,
    label: questionLabel(field.name.replace(/\?+$/, "")),
    value: field.values.join(", "),
  }));
  const adId = lead.adId ?? notice.adId;
  return {
    platform: "meta",
    leadId: notice.leadId,
    formId: lead.formId ?? notice.formId,
    campaign: lead.campaignName ? lead.campaignName.slice(0, 120) : null,
    ...adLeadFields(answers),
    isTest: adId === null && lead.isOrganic !== true,
  };
}
