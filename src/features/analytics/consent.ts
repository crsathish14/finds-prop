/**
 * The visitor's choice about analytics cookies (ADR-230). Nothing is sent to Google Analytics, and its script is not
 * even loaded, until the visitor presses Accept; Reject, or no answer yet, keeps it off. The choice is a per-browser
 * preference, so it lives in localStorage (not a cookie) and nothing on the server depends on it. Storage can be
 * missing or refuse to answer (a private window, blocked site data), so every access is guarded and a copy in memory
 * keeps the choice for the rest of the visit.
 */
export type AnalyticsChoice = "accepted" | "rejected";

/** Bumping the version asks every visitor again (for example when what is collected changes). */
const STORAGE_KEY = "findsprop:analytics-consent:v1";

const listeners = new Set<() => void>();
let choiceInMemory: AnalyticsChoice | null = null;

const isChoice = (value: unknown): value is AnalyticsChoice =>
  value === "accepted" || value === "rejected";

/** The stored choice, or null when the visitor has not answered. */
export function readChoice(): AnalyticsChoice | null {
  if (choiceInMemory) return choiceInMemory;
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return isChoice(stored) ? stored : null;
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
