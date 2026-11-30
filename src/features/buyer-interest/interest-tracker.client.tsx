"use client";

import { useEffect, useRef } from "react";
import { recordInterestAction } from "./actions";
import type { RecordInterestInput } from "./schemas";

/** The browser event the call-back notice listens for (ADR-226): something just added points. */
export const INTEREST_EVENT = "findsprop:interest";

/**
 * Records one buyer interest action for the signed-in customer (ADR-226): a home's or a project's page was opened, or a
 * home is on the compare page. It runs once per item from the browser, so a crawler that only reads the HTML is not
 * counted; a visitor who is not signed in is refused by the server and nothing happens. It draws nothing and never
 * shows an error. The page renders it only while `FLAG_BUYER_INTEREST` is on.
 */
export function InterestTracker({ item }: { item: RecordInterestInput }) {
  const recorded = useRef<string | null>(null);
  const name = `${item.kind}:${item.key}:${item.action}`;
  useEffect(() => {
    if (recorded.current === name) return;
    recorded.current = name;
    recordInterestAction(item)
      .then((result) => {
        if (result.ok && result.data.recorded) window.dispatchEvent(new Event(INTEREST_EVENT));
      })
      .catch(() => undefined);
    // `item` is read once per name: a new object with the same values must not record again.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the name holds every value of the item
  }, [name]);
  return null;
}
