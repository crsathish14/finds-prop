"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import {
  CONTACT_ID_ATTRIBUTE,
  CONTACT_METHOD_ATTRIBUTE,
  CONTACT_METHODS,
  CONTACT_TARGETS,
  CONTACT_TYPE_ATTRIBUTE,
} from "./contact-attributes";
import { readChoice, serverChoice, subscribeChoice } from "./consent";
import {
  trackMetaContact,
  trackMetaSearch,
  trackMetaViewContent,
  type MetaSearchInput,
  type MetaViewContentInput,
} from "./events";

/** A public id as this site makes them (a home's short id, a project's slug): anything else is not sent. */
const PUBLIC_ID = /^[a-z0-9][a-z0-9-]{0,119}$/i;

function useAccepted(): boolean {
  return useSyncExternalStore(subscribeChoice, readChoice, serverChoice) === "accepted";
}

/**
 * Sends one event once per page and per set of facts, as soon as the visitor has accepted (on a page opened before
 * the answer, the moment they press Accept). Nothing is sent, or kept, before that. `sendEvent` is one of the
 * module's own helpers, so it never changes.
 */
function useOnceAccepted<T>(facts: T, sendEvent: (facts: T) => void): void {
  const accepted = useAccepted();
  const sent = useRef<string | null>(null);
  const key = JSON.stringify(facts);
  useEffect(() => {
    if (!accepted || sent.current === key) return;
    sent.current = key;
    sendEvent(JSON.parse(key) as T);
  }, [accepted, key, sendEvent]);
}

/** Meta `ViewContent` for a home's or a project's page (ADR-244). Draws nothing. */
export function MetaViewContent(props: MetaViewContentInput) {
  useOnceAccepted(props, trackMetaViewContent);
  return null;
}

/** Meta `Search` for a results page, from the picked filters only (ADR-244). Draws nothing. */
export function MetaSearch(props: MetaSearchInput) {
  useOnceAccepted(props, trackMetaSearch);
  return null;
}

const isMethod = (value: string | undefined): value is (typeof CONTACT_METHODS)[number] =>
  CONTACT_METHODS.some((method) => method === value);
const isTarget = (value: string | undefined): value is (typeof CONTACT_TARGETS)[number] =>
  CONTACT_TARGETS.some((target) => target === value);

/**
 * Counts a Meta `Contact` when a link marked with `metaContactAttributes` is pressed (ADR-244). Mounted with the Pixel,
 * so only after Accept. One listener on the document, in the capture phase, so it sees the press even where a button
 * stops it; the link itself works as before.
 */
export function MetaContactClicks() {
  useEffect(() => {
    function onClick(event: MouseEvent) {
      const start = event.target;
      if (!(start instanceof Element)) return;
      const link = start.closest("[" + CONTACT_METHOD_ATTRIBUTE + "]");
      if (!link) return;
      const method = link.getAttribute(CONTACT_METHOD_ATTRIBUTE) ?? undefined;
      const type = link.getAttribute(CONTACT_TYPE_ATTRIBUTE) ?? undefined;
      if (!isMethod(method) || !isTarget(type)) return;
      const id = link.getAttribute(CONTACT_ID_ATTRIBUTE);
      trackMetaContact({ method, type, id: id && PUBLIC_ID.test(id) ? id : null });
    }
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);
  return null;
}
