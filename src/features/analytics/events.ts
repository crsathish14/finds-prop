import { readChoice } from "./consent";

/**
 * One Google Analytics event (ADR-230, ADR-235), sent only after the visitor accepted analytics and only where the
 * tag is loaded (production with a measurement id): otherwise nothing happens. Never pass personal data; names and
 * values are the code's own (a step of the 3D view, a project's slug).
 */
export function trackAnalyticsEvent(
  name: string,
  params: Record<string, string | number | boolean> = {},
): void {
  if (typeof window === "undefined" || readChoice() !== "accepted") return;
  const tag = (window as Window & { gtag?: (...args: unknown[]) => void }).gtag;
  if (typeof tag === "function") tag("event", name, params);
}

/*
 * Meta's standard events (ADR-244, amending ADR-243). Each one is a typed helper below, so a caller can only hand over
 * the code's own facts (an id, a type, a price, a city name from the database or the city list), never free text:
 * no name, phone, email, typed search words or chat text can reach Meta. Advanced matching stays off.
 */

type Fbq = (...args: unknown[]) => void;
type MetaParams = Record<string, string | number | string[]>;
type MetaCall = { name: string; params: MetaParams; eventID?: string };

/** What the page is about, as Meta's `content_type` (Meta's catalogue words are not used; these are ours). */
export type MetaContentType = "property" | "project";
/** Whose number a Call or WhatsApp button reaches. */
export type MetaContactTarget = MetaContentType | "agent" | "builder";

const CURRENCY = "INR";
/** Events waiting for the Pixel's script after the visitor accepted (never before): at most this many. */
const WAITING_MAX = 20;
/** How often, and for how long, the waiting events look for the Pixel. */
const WAIT_STEP_MS = 250;
const WAIT_STEPS = 40;

let waiting: MetaCall[] = [];
let waitTimer: ReturnType<typeof setInterval> | null = null;

function pixel(): Fbq | null {
  const fbq = (window as Window & { fbq?: unknown }).fbq;
  return typeof fbq === "function" ? (fbq as Fbq) : null;
}

function call(fbq: Fbq, event: MetaCall): void {
  if (event.eventID === undefined) fbq("track", event.name, event.params);
  else fbq("track", event.name, event.params, { eventID: event.eventID });
}

function stopWaiting(): void {
  if (waitTimer !== null) clearInterval(waitTimer);
  waitTimer = null;
}

/**
 * Hands one event to the Pixel. Before the visitor accepted, or after they refused, nothing happens and nothing is
 * kept. Just after Accept the Pixel's script may not have run yet (it is put in the page by the same render), so the
 * event waits for it, briefly; where there is no Pixel at all (no id outside production) the wait ends with nothing
 * sent.
 */
function send(event: MetaCall): void {
  if (typeof window === "undefined" || readChoice() !== "accepted") return;
  const fbq = pixel();
  if (fbq) {
    call(fbq, event);
    return;
  }
  if (waiting.length >= WAITING_MAX) return;
  waiting.push(event);
  if (waitTimer !== null) return;
  let steps = 0;
  waitTimer = setInterval(() => {
    steps += 1;
    const ready = readChoice() === "accepted" ? pixel() : null;
    if (ready) {
      const due = waiting;
      waiting = [];
      stopWaiting();
      for (const item of due) call(ready, item);
      return;
    }
    if (steps >= WAIT_STEPS || readChoice() !== "accepted") {
      waiting = [];
      stopWaiting();
    }
  }, WAIT_STEP_MS);
}

/**
 * What a form sends with an enquiry or a visit booking as `adsConsent` (ADR-245): true only when the visitor pressed
 * Accept. The server tells Meta's Conversions API about the send only then. Reject or no answer is false.
 */
export function adsConsentGiven(): boolean {
  return typeof window !== "undefined" && readChoice() === "accepted";
}

/** Test helper: forget the waiting events. */
export function resetMetaEventsForTests(): void {
  waiting = [];
  stopWaiting();
}

/** A whole number of rupees above zero, or nothing. */
const rupees = (value: number | null | undefined): number | undefined =>
  typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.round(value) : undefined;

/** Leaves out what is not known, so Meta never gets an empty value. */
function known(params: Record<string, string | number | string[] | null | undefined>): MetaParams {
  const kept: MetaParams = {};
  for (const [key, value] of Object.entries(params)) {
    if (value === null || value === undefined || value === "") continue;
    kept[key] = value;
  }
  return kept;
}

export type MetaViewContentInput = {
  type: MetaContentType;
  /** The public id: a home's short id, a project's slug. */
  id: string;
  /** "sale" or "rent" for a home; the project's property type (or "project" when it has none). */
  category: string;
  /** The home's kind (apartment, villa, plot...), when known. */
  propertyType?: string | null | undefined;
  /** Whole rupees, when there is a price. */
  price?: number | null | undefined;
  /** The city's name as stored with the listing, when known. */
  city?: string | null | undefined;
};

/** `ViewContent`: a home's page or a project's page was opened. */
export function trackMetaViewContent(input: MetaViewContentInput): void {
  const value = rupees(input.price);
  send({
    name: "ViewContent",
    params: known({
      content_ids: [input.id],
      content_type: input.type,
      content_category: input.category,
      property_type: input.propertyType,
      ...(value === undefined ? {} : { value, currency: CURRENCY }),
      city: input.city,
    }),
  });
}

export type MetaSearchInput = {
  type: MetaContentType;
  /** The city's name from the city list (the header's choice), never typed text. */
  city?: string | null | undefined;
  /** The filters picked from the lists: "sale" or "rent", the kind of home, bedrooms, the budget in rupees. */
  listingType?: string | null | undefined;
  propertyType?: string | null | undefined;
  bhk?: number | null | undefined;
  minPrice?: number | null | undefined;
  maxPrice?: number | null | undefined;
};

/** `Search`: a results page was shown for the picked filters. No search words: only the values picked from lists. */
export function trackMetaSearch(input: MetaSearchInput): void {
  const min = rupees(input.minPrice);
  const max = rupees(input.maxPrice);
  send({
    name: "Search",
    params: known({
      content_type: input.type,
      content_category: input.listingType,
      property_type: input.propertyType,
      bhk: typeof input.bhk === "number" && input.bhk > 0 ? input.bhk : undefined,
      min_price: min,
      max_price: max,
      ...(min === undefined && max === undefined ? {} : { currency: CURRENCY }),
      city: input.city,
    }),
  });
}

export type MetaContactInput = {
  method: "call" | "whatsapp";
  type: MetaContactTarget;
  /** The project's slug, when the button is on a project's page. */
  id?: string | null | undefined;
};

/** `Contact`: a real Call or WhatsApp link was pressed (a guest's button that only opens the sign-in is not one). */
export function trackMetaContact(input: MetaContactInput): void {
  send({
    name: "Contact",
    params: known({
      content_type: input.type,
      content_ids: input.id ? [input.id] : undefined,
      contact_method: input.method,
    }),
  });
}

export type MetaLeadInput = {
  type: MetaContentType;
  /** The home's short id or the project's slug, when known (the chat's card does not say). */
  id?: string | null | undefined;
  /**
   * The id Meta counts the event by: the form's idempotency key, which the server action already receives, so the
   * Conversions API (ADR-243, PR 3) can send the same event from the server and Meta counts it once.
   */
  eventID: string;
};

function leadParams(input: MetaLeadInput): MetaParams {
  return known({ content_type: input.type, content_ids: input.id ? [input.id] : undefined });
}

/** `Lead`: an enquiry was sent and the server said it was received. */
export function trackMetaLead(input: MetaLeadInput): void {
  send({ name: "Lead", params: leadParams(input), eventID: input.eventID });
}

/** `Schedule`: a site visit was booked and the server said it was received. */
export function trackMetaSchedule(input: MetaLeadInput): void {
  send({ name: "Schedule", params: leadParams(input), eventID: input.eventID });
}
