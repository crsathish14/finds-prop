/**
 * The visitor's choice about analytics and advertising cookies (ADR-230, ADR-243). Nothing is sent to Google Analytics
 * or Meta, and their scripts are not even loaded, until the visitor presses Accept; one answer covers both (owner, 12 Dec
 * 2026). Reject, or no answer yet, keeps them off. Clarity is told the same answer (ADR-230).
 *
 * Where the answer is kept (owner, 16 Dec 2026):
 * - Accept on the banner, and the on/off choice on the cookies page, are saved in localStorage. They hold across tabs,
 *   so a visitor who accepted is not asked again.
 * - Reject on the banner is saved in sessionStorage only. It holds in this tab across reloads, and a new tab asks again.
 *
 * Reading order: the answer saved in localStorage, then this tab's answer in sessionStorage, then the copy in memory.
 * The copy in memory keeps the answer for the rest of the visit when storage is blocked or refuses to save. Storage can
 * be missing or refuse to answer (a private window, blocked site data), so every access is guarded.
 */
export type AnalyticsChoice = "accepted" | "rejected";

/**
 * The key of the answer, in localStorage and in sessionStorage. A new version asks every visitor again: v2 (ADR-243) is
 * the Accept that also turns on the Meta Pixel.
 */
const STORAGE_KEY = "findsprop:analytics-consent:v2";
/** The v1 answer (ADR-230). It is removed, never read; see moveAwayPreviousAnswer. */
const PREVIOUS_KEY = "findsprop:analytics-consent:v1";

const listeners = new Set<() => void>();
/** The answer this visit last made, kept for the case where storage cannot hold it. */
let choiceInMemory: AnalyticsChoice | null = null;

const isChoice = (value: unknown): value is AnalyticsChoice =>
  value === "accepted" || value === "rejected";

/** The answer one storage holds, or null when it holds none or refuses to answer. */
function storedAnswer(read: () => string | null): AnalyticsChoice | null {
  try {
    const stored = read();
    return isChoice(stored) ? stored : null;
  } catch {
    return null;
  }
}

/**
 * Removes the v1 answer, so that it never counts again. Neither of its values is carried into v2. An Accept given under
 * the v1 words named Google Analytics only, so it does not cover the Meta Pixel (ADR-243, owner, 12 Dec 2026): that
 * visitor is asked again. A v1 Reject is not kept either (owner, 16 Dec 2026): that visitor is asked once more.
 */
function moveAwayPreviousAnswer(): void {
  try {
    if (window.localStorage.getItem(PREVIOUS_KEY) !== null) {
      window.localStorage.removeItem(PREVIOUS_KEY);
    }
  } catch {
    // Storage is blocked or refuses to answer: the old key stays where it is, unread.
  }
}

/** The stored choice, or null when the visitor has not answered. */
export function readChoice(): AnalyticsChoice | null {
  moveAwayPreviousAnswer();
  return (
    storedAnswer(() => window.localStorage.getItem(STORAGE_KEY)) ??
    storedAnswer(() => window.sessionStorage.getItem(STORAGE_KEY)) ??
    choiceInMemory
  );
}

/**
 * Saves the answer across tabs (localStorage): Accept on the banner, and Turn on or Turn off on the cookies page. A reject
 * this tab saved earlier is cleared, so the saved answer is the one that counts.
 */
export function writeChoice(choice: AnalyticsChoice): void {
  choiceInMemory = choice;
  try {
    window.localStorage.setItem(STORAGE_KEY, choice);
  } catch {
    // The choice still holds for this visit through the copy in memory.
  }
  try {
    window.sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage is blocked, so there is no reject of this tab to clear.
  }
  for (const listener of listeners) listener();
}

/**
 * Reject on the banner (owner, 16 Dec 2026): remembered in this tab only, in sessionStorage. The banner stays hidden
 * across reloads of this tab; a new tab asks again. Nothing about it is saved across tabs.
 */
export function rejectForThisTab(): void {
  choiceInMemory = "rejected";
  try {
    window.sessionStorage.setItem(STORAGE_KEY, "rejected");
  } catch {
    // The reject still holds for this visit through the copy in memory.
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
