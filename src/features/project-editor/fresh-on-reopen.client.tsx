"use client";

import { Fragment, useLayoutEffect, useRef, useState, type ReactNode } from "react";

/**
 * Starts its children again each time the page is opened again (ADR-256, Part 5).
 *
 * With `cacheComponents` on, Next.js does not unmount a page the person leaves: it hides it with React's `<Activity>`
 * and shows the same tree when the page is opened again, with every `useState` and `useRef` as it was (Next's guide
 * "Preserving UI state"). For a form that is right when someone comes back to finish. For the project flow it is
 * wrong: "New project" showed the steps the last visit had opened, with its old answers, and the same idempotency
 * key, so the second project would have been the first one's draft again.
 *
 * When a hidden page is shown again its layout effect runs again; this component then changes the key of its
 * children, so they mount from the props of this visit (also the freshest stored draft, not the one the hidden
 * page was holding). The change is made before the screen is painted, so the old answers are never seen.
 *
 * Going between the steps of one visit does not hide the page, so nothing is lost there.
 *
 * React's development mode runs every effect, its cleanup and the effect again right after a mount to look for
 * leaks. That is not a hide, and a reset there would drop the AI-filled answers that `wizard-carry.ts` hands on once.
 * A real hide is told apart by time: the cleanup only counts as a leave after a task has passed.
 */
export function FreshOnReopen({ children }: { children: ReactNode }) {
  const [visit, setVisit] = useState(0);
  const left = useRef(false);
  const leaving = useRef<ReturnType<typeof setTimeout> | null>(null);

  useLayoutEffect(() => {
    if (leaving.current !== null) clearTimeout(leaving.current);
    leaving.current = null;
    if (left.current) {
      left.current = false;
      setVisit((count) => count + 1);
    }
    return () => {
      leaving.current = setTimeout(() => {
        left.current = true;
      }, 0);
    };
  }, []);

  return <Fragment key={visit}>{children}</Fragment>;
}
