"use client";

import Script from "next/script";
import { useEffect, useSyncExternalStore } from "react";
import { readChoice, subscribeChoice, type AnalyticsChoice } from "./consent";

/**
 * Microsoft Clarity (owner decision, 15 Dec 2026): session recordings and heat maps on the public pages. Clarity's tag
 * loads for every visitor. Its consent mode decides what it may store, and this file passes the visitor's answer to it:
 * no consent call before an answer, analytics granted after Accept, denied after Reject. Advertising is always denied,
 * as it is for Google Analytics (ADR-230).
 */

/** A Clarity project id: 8 to 16 lowercase letters or digits, the rule in src/lib/public-env.ts. */
const CLARITY_PROJECT_ID = /^[a-z0-9]{8,16}$/;

/**
 * The consent call for one answer. Both keys are sent on every call, because the docs do not say whether a call with one
 * key keeps the other value.
 */
function clarityConsent(choice: AnalyticsChoice) {
  return {
    ad_Storage: "denied",
    analytics_Storage: choice === "accepted" ? "granted" : "denied",
  };
}

/**
 * The name Clarity's snippet keeps its queue under. It is a constant because the lint rule against short names would
 * otherwise flag the two-letter property name.
 */
const QUEUE_KEY = "q";

/** Clarity's queue, as its own snippet defines it: a call made before the tag has loaded waits until the tag runs. */
type ClarityQueue = ((...args: unknown[]) => void) & { [QUEUE_KEY]?: unknown[][] };
type ClarityWindow = Window & { clarity?: ClarityQueue };

/** Sends one call to Clarity, queueing it when the tag is not there yet (the bootstrap defines the same queue). */
function callClarity(...args: unknown[]): void {
  const target = window as ClarityWindow;
  if (typeof target.clarity !== "function") {
    const queue: ClarityQueue = (...queued) => {
      queue[QUEUE_KEY] = [...(queue[QUEUE_KEY] ?? []), queued];
    };
    target.clarity = queue;
  }
  target.clarity(...args);
}

/**
 * Clarity's install snippet with the project id: it defines the queue and loads the tag from www.clarity.ms. The id has
 * passed CLARITY_PROJECT_ID, so nothing in the id can close the string or change the script.
 */
function clarityBootstrap(projectId: string): string {
  return (
    "(function(c,l,a,r,i,t,y){" +
    "c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};" +
    "t=l.createElement(r);t.async=1;t.src='https://www.clarity.ms/tag/'+i;" +
    "y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);" +
    `})(window,document,"clarity","script","${projectId}");`
  );
}

/** Before the first browser render no answer is known, so the server render assumes none and nothing is sent. */
function noAnswerYet(): AnalyticsChoice | null {
  return null;
}

/**
 * What the public layouts render when a Clarity project id is set: the tag for every visitor, and the consent call once
 * the visitor has answered, on every page load and at once when the answer changes. An id in any other shape renders
 * nothing and sends nothing.
 */
export function ClarityHost({ projectId }: { projectId: string }) {
  const choice = useSyncExternalStore(subscribeChoice, readChoice, noAnswerYet);
  const enabled = CLARITY_PROJECT_ID.test(projectId);

  useEffect(() => {
    if (!enabled || choice === null) return;
    callClarity("consentv2", clarityConsent(choice));
  }, [enabled, choice]);

  if (!enabled) return null;
  return (
    <Script id="clarity-bootstrap" strategy="afterInteractive">
      {clarityBootstrap(projectId)}
    </Script>
  );
}
