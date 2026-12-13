/**
 * The visitor's choice about analytics and advertising cookies (ADR-230, ADR-243). Nothing is sent to Google Analytics
 * or Meta, and their scripts are not even loaded, until the visitor presses Accept; one answer covers both (owner, 12 Dec
 * 2026); Reject, or no answer yet, keeps it off. The choice is a per-browser
 * preference, so it lives in localStorage (not a cookie) and nothing on the server depends on it. Storage can be
 * missing or refuse to answer (a private window, blocked site data), so every access is guarded and a copy in memory
 * keeps the choice for the rest of the visit.
 */
export type AnalyticsChoice = "accepted" | "rejected";

/**
 * Bumping the version asks every visitor again (for example when what is collected changes). v2 (ADR-243): the Accept
 * now also turns on the Meta Pixel, so an Accept given under the v1 words (Google Analytics only) no longer counts.
 */
const STORAGE_KEY = "findsprop:analytics-consent:v2";
/** The v1 answer. Only its Reject is still honoured: a visitor who refused analytics is not asked about more. */
const PREVIOUS_KEY = "findsprop:analytics-consent:v1";

const listeners = new Set<() => void>();
let choiceInMemory: AnalyticsChoice | null = null;

const isChoice = (value: unknown): value is AnalyticsChoice =>
  value === "accepted" || value === "rejected";

/** The stored choice, or null when the visitor has not answered. */
export function readChoice(): AnalyticsChoice | null {
  if (choiceInMemory) return choiceInMemory;
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (isChoice(stored)) return stored;
    return window.localStorage.getItem(PREVIOUS_KEY) === "rejected" ? "rejected" : null;
  } catch {
    return null;
  }
}

export function writeChoice(choice: AnalyticsChoice): void {
  choiceInMemory = choice;
  try {
    window.localStorage.setItem(STORAGE_KEY, choice);
  } catch {
    // The choice still holds for this visit through the copy in memory.
  }
  for (const listener of listeners) listener();
}

export function subscribeChoice(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

/**
 * What the server and the first browser render assume. "rejected" means: no banner and no script, so neither can
 * flash before the browser has read the real choice.
 */
export function serverChoice(): AnalyticsChoice | null {
  return "rejected";
}

/** Test helper: forget the visit's copy in memory. */
export function resetChoiceForTests(): void {
  choiceInMemory = null;
}

/** Only a GA4 measurement id ("G-" and letters or digits) is ever put in the page. */
export const MEASUREMENT_ID = /^G-[A-Z0-9]{4,16}$/;

/** Only a Meta Pixel id (digits only) is ever put in the page (ADR-243). */
export const PIXEL_ID = /^[0-9]{6,20}$/;
