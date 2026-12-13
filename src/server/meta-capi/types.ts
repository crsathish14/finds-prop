/**
 * Meta's Conversions API, for the two events that also fire in the browser after a send the server confirmed:
 * `Lead` (an enquiry) and `Schedule` (a site visit), ADR-245 amending ADR-244. The server sends the same event with the
 * same id as the browser Pixel, so Meta counts it once. It goes through one interface (R-BE-09) with a timeout.
 */

/** The two events the server sends. They are the browser Pixel's own names, so Meta can match the two copies. */
type MetaServerEventName = "Lead" | "Schedule";

/** What the event was about, as the browser's `content_type` (ADR-244). */
type MetaServerContentType = "property" | "project";

/** How long one call to Meta may take, in milliseconds. It runs after the visitor's answer, so this only bounds the work. */
export const META_CAPI_TIMEOUT_MS = 3000;

/** The event, as the action knows it: the code's own facts only, never anything the visitor typed. */
export interface MetaServerEventInput {
  eventName: MetaServerEventName;
  /** The form's one-time key: the same value the browser gave the Pixel as `eventID`. */
  eventId: string;
  contentType: MetaServerContentType;
  /** The home's short id or the project's slug, exactly when the browser event has one. */
  contentId?: string | undefined;
}

/** What the request says about the browser, read on the server. Nothing here is typed by the visitor. */
export interface MetaRequestFacts {
  /** The page the form was on, from the Referer header. */
  referer: string | null;
  ip: string | null;
  userAgent: string | null;
  /** The Pixel's own cookies, when the browser has them. */
  fbp: string | null;
  fbc: string | null;
}

/**
 * The only user data ever sent. Advanced matching is off (owner, 12 Dec 2026): no email, phone, name or any other
 * identifier, hashed or not. The type is closed, so adding one is a code change a reviewer sees.
 */
export interface MetaUserData {
  client_user_agent: string;
  client_ip_address?: string;
  fbp?: string;
  fbc?: string;
}

export interface MetaCustomData {
  content_type: MetaServerContentType;
  content_ids?: string[];
}

/** One server event in Meta's shape. */
export interface MetaServerEvent {
  event_name: MetaServerEventName;
  /** Unix time in seconds. */
  event_time: number;
  event_id: string;
  action_source: "website";
  event_source_url: string;
  user_data: MetaUserData;
  custom_data: MetaCustomData;
}

export type MetaCapiFailure = "timeout" | "unreachable" | "auth" | "refused";

/** A failed send. The message holds the status and Meta's code only: never the token or the event. */
export class MetaCapiError extends Error {
  readonly reason: MetaCapiFailure;
  constructor(reason: MetaCapiFailure, message: string) {
    super(message);
    this.name = "MetaCapiError";
    this.reason = reason;
  }
}

export interface MetaConversionsClient {
  send(event: MetaServerEvent): Promise<void>;
}
