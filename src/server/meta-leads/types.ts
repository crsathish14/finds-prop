/**
 * Reading one Meta Lead Ads lead goes through one interface (R-BE-09, ADR-229). The webhook only says a lead exists;
 * the lead itself is read from the Graph API with the system user's token. A fake exists for tests.
 */

/**
 * The Graph API version, checked on Meta's changelog on 1 Dec 2026: v27.0 (released 4 Nov 2026) is the newest, and
 * Meta's lead retrieval guide uses it. Move it forward on purpose, after reading that version's changelog.
 */
export const META_GRAPH_VERSION = "v27.0";

/** How long one Graph call may take before it gives up, in milliseconds. */
export const META_TIMEOUT_MS = 5000;

/** One answer on the form: Meta's field name ("full_name", "phone_number" or a custom question's key) and its values. */
export interface MetaLeadField {
  name: string;
  values: string[];
}

export interface MetaLead {
  id: string;
  adId: string | null;
  formId: string | null;
  campaignName: string | null;
  /** True when the lead came from the Page's own form with no ad; null when Meta did not say. */
  isOrganic: boolean | null;
  fields: MetaLeadField[];
}

/**
 * Why a lead could not be read. `not_found`: Meta has no such lead (a sample from the dashboard's Test button, or a
 * deleted lead), so trying again will not help. `auth`: the token or permissions are wrong. `timeout` and `failed`:
 * try again later.
 */
export type MetaLeadFailure = "not_found" | "auth" | "timeout" | "failed";

/** Never holds the token, the lead's answers or a Graph error message (which can quote the request). */
export class MetaLeadReadError extends Error {
  readonly failure: MetaLeadFailure;

  constructor(failure: MetaLeadFailure, message: string) {
    super(message);
    this.name = "MetaLeadReadError";
    this.failure = failure;
  }
}

export interface MetaLeadReader {
  read(leadId: string): Promise<MetaLead>;
}
