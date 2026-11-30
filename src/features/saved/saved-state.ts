import { signalInterest } from "@/lib/interest-signals";
import { notify } from "@/lib/notify";
import { isSessionEnded } from "@/lib/session-ended";
import {
  readSavedHomes,
  saveHomeAction,
  saveProjectAction,
  unsaveHomeAction,
  unsaveProjectAction,
} from "./actions";

/**
 * The visitor's saved homes in the browser, shared by every heart on the page. One read asks the server
 * who is signed in and which homes they saved; after that a tap changes the set at once and the server
 * is asked to match, and a failure puts the set back. A signed-out tap remembers the home for this tab
 * and sends the visitor to sign in; when they come back signed in, the home is saved once (BR-06:
 * the return address is checked by sign-in, and nothing here is trusted from the address). A session that
 * ended after the page was opened is the same as signed out: the server's "not signed in" sends the
 * visitor to sign in too, instead of a "could not save" (S5-T07).
 * Projects share the set (ADR-227: for a customer a project is a home): a home is kept by its short id and a project
 * by `projectKey(slug)`, which can never be a short id.
 */
export type SavedSnapshot = {
  ready: boolean;
  signedIn: boolean;
  saved: ReadonlySet<string>;
};

/** What a tap did: saved, removed, sent to sign in, or failed (and put back). */
export type ToggleOutcome = "saved" | "removed" | "signed-out" | "failed";

const PENDING_KEY = "findsprop:pending-save:v1";

/** The prefix that marks a project in the set; a short id has no colon. */
const PROJECT_PREFIX = "project:";

/** The key of a project in the saved set (a home's key is its short id). */
export function projectKey(slug: string): string {
  return `${PROJECT_PREFIX}${slug}`;
}

const EMPTY: SavedSnapshot = { ready: false, signedIn: false, saved: new Set() };
let snapshot: SavedSnapshot = EMPTY;
const listeners = new Set<() => void>();
let loading: Promise<boolean> | null = null;

function emit(next: SavedSnapshot) {
  snapshot = next;
  for (const listener of listeners) listener();
}

export function getSavedSnapshot(): SavedSnapshot {
  return snapshot;
}

export function subscribeSaved(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The browser may refuse storage (a private window, blocked site data); the tap still works without it. */
function readPending(): string | null {
  try {
    return window.sessionStorage.getItem(PENDING_KEY);
  } catch {
    return null;
  }
}

function writePending(key: string | null) {
  try {
    if (key === null) window.sessionStorage.removeItem(PENDING_KEY);
    else window.sessionStorage.setItem(PENDING_KEY, key);
  } catch {
    // Without storage a visitor who signs in must tap Save again; nothing else breaks.
  }
}

function setOne(key: string, saved: boolean) {
  const next = new Set(snapshot.saved);
  if (saved) next.add(key);
  else next.delete(key);
  emit({ ...snapshot, saved: next });
}

/** Asks the server to save or remove one home or project. */
function ask(key: string, saved: boolean) {
  if (key.startsWith(PROJECT_PREFIX)) {
    const slug = key.slice(PROJECT_PREFIX.length);
    return saved ? saveProjectAction({ slug }) : unsaveProjectAction({ slug });
  }
  return saved ? saveHomeAction({ shortId: key }) : unsaveHomeAction({ shortId: key });
}

/**
 * Changes one home at once, then asks the server; a refusal puts the set back. "ended" means the server
 * said the visitor is no longer signed in (the session ended after this page was opened).
 */
async function change(key: string, saved: boolean): Promise<"ok" | "failed" | "ended"> {
  setOne(key, saved);
  const result = await ask(key, saved);
  if (result.ok) {
    // A save may have earned buyer interest points (ADR-226): the notice, if any, may now ask.
    if (saved) signalInterest();
    return "ok";
  }
  setOne(key, !saved);
  return isSessionEnded(result) ? "ended" : "failed";
}

/**
 * Reads the visitor's saved homes once; later calls wait for the same read. `savedMessage` is the
 * words for the confirmation of a home saved on the way back from sign-in. A failed read is not
 * kept, so the next tap reads again.
 */
export function ensureSavedLoaded(savedMessage: string): Promise<boolean> {
  if (snapshot.ready) return Promise.resolve(true);
  loading ??= (async () => {
    const result = await readSavedHomes({});
    if (!result.ok) {
      loading = null;
      return false;
    }
    emit({
      ready: true,
      signedIn: result.data.signedIn,
      saved: new Set([...result.data.shortIds, ...result.data.projectSlugs.map(projectKey)]),
    });
    const pending = readPending();
    if (pending !== null && result.data.signedIn) {
      writePending(null);
      if (!snapshot.saved.has(pending) && (await change(pending, true)) === "ok") {
        notify.success(savedMessage);
      }
    }
    return true;
  })();
  return loading;
}

/**
 * A tap on a heart or the save button. `key` is a home's short id or `projectKey(slug)`. `signInHref` is where a
 * signed-out visitor goes; `go` moves the browser there (passed in so the test can check it without leaving the
 * page).
 */
export async function toggleSaved(
  key: string,
  signInHref: string,
  go: (href: string) => void = (href) => window.location.assign(href),
): Promise<ToggleOutcome> {
  if (!(await ensureSavedLoaded(""))) return "failed";
  if (!snapshot.signedIn) {
    writePending(key);
    go(signInHref);
    return "signed-out";
  }
  const saved = !snapshot.saved.has(key);
  const outcome = await change(key, saved);
  if (outcome === "ended") {
    // The session ended since the page was opened: from here on this tab is signed out.
    emit({ ready: true, signedIn: false, saved: new Set() });
    if (saved) writePending(key);
    go(signInHref);
    return "signed-out";
  }
  if (outcome === "failed") return "failed";
  return saved ? "saved" : "removed";
}

/**
 * Reads the visitor's saved homes again, after something other than a heart changed them (the AI chat saved or removed
 * one in words, ADR-228). Before the first read there is nothing to refresh: that read will see the change. A failed
 * read keeps what the hearts show.
 */
export async function reloadSaved(): Promise<void> {
  if (!snapshot.ready) return;
  const result = await readSavedHomes({});
  if (!result.ok) return;
  emit({
    ready: true,
    signedIn: result.data.signedIn,
    saved: new Set([...result.data.shortIds, ...result.data.projectSlugs.map(projectKey)]),
  });
}

/** Test helper: forget everything, as a new page load would. */
export function resetSavedForTests() {
  snapshot = EMPTY;
  loading = null;
  listeners.clear();
  writePending(null);
}
