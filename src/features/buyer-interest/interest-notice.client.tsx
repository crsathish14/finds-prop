"use client";

import { useTranslations } from "next-intl";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { InterestNotice } from "@/components/domain/interest-notice";
import {
  CHAT_IDLE_EVENT,
  INTEREST_EVENT,
  isChatBusy,
  storedChatState,
} from "@/lib/interest-signals";
import { notify } from "@/lib/notify";
import { answerInterestNoticeAction, nextInterestNoticeAction } from "./actions";
import type { InterestNotice as Notice, NoticeAnswerInput } from "./schemas";

/** How long the notice stays up when nobody touches it (owner, 30 Nov 2026). */
export const NOTICE_SHOW_MS = 8_000;
/** How long the thank-you stays up. */
export const THANKS_SHOW_MS = 5_000;
/** The least time between two questions to the server from one page. */
const ASK_GAP_MS = 20_000;
/** After the chat answers, its points are written just after: the notice asks a moment later. */
const AFTER_CHAT_MS = 3_000;
/** After a new page or a save, the page settles first. */
const AFTER_PAGE_MS = 1_500;
/** The day (India time) a notice was last shown in this browser, so the server is not asked again that day. */
const SHOWN_DAY_KEY = "findsprop:interest-notice-day";

function indiaDay(now: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(now);
}

function shownToday(): boolean {
  try {
    return window.localStorage.getItem(SHOWN_DAY_KEY) === indiaDay(new Date());
  } catch {
    return false;
  }
}

function markShownToday(): void {
  try {
    window.localStorage.setItem(SHOWN_DAY_KEY, indiaDay(new Date()));
  } catch {
    // A browser that refuses storage simply asks the server, which keeps one notice a day anyway.
  }
}

/** True while the visitor is typing: a text box, a text area or an editable area has focus. */
export function isTyping(): boolean {
  const active = document.activeElement;
  if (active === null) return false;
  if (active instanceof HTMLTextAreaElement) return true;
  if (active instanceof HTMLInputElement) {
    return !["button", "checkbox", "radio", "submit", "reset", "range", "file"].includes(
      active.type,
    );
  }
  return active instanceof HTMLElement && active.isContentEditable;
}

/**
 * The buyer interest call-back notice (ADR-226), mounted once in the site's layouts while `FLAG_BUYER_INTEREST` is on.
 * It asks the server for a notice when a page opens, after something earned points and after the chat answered; never
 * while the visitor is typing or the chat is answering. The server decides everything else (5 points, a builder or an
 * agent, one a day, the pauses, the homes the chat offered) and records that it was shown. The notice stays 8 seconds,
 * paused while the pointer is on it or focus is inside it; Call back shows the thank-you; Not now and the close button
 * send their answer; no answer counts as the close button (the server already paused that home for 6 days).
 */
export function InterestNoticeHost() {
  const translate = useTranslations("buyerInterest.notice");
  const errors = useTranslations("errors");
  const closeLabel = useTranslations("common")("close");
  const pathname = usePathname();
  const [notice, setNotice] = useState<Notice | null>(null);
  const [thanks, setThanks] = useState(false);
  const [pending, setPending] = useState(false);
  const [paused, setPaused] = useState(false);
  const lastAsk = useRef(0);
  const showing = useRef(false);

  const ask = useCallback(async () => {
    if (showing.current || isChatBusy() || isTyping() || shownToday()) return;
    const now = Date.now();
    if (now - lastAsk.current < ASK_GAP_MS) return;
    lastAsk.current = now;
    try {
      const result = await nextInterestNoticeAction({ chatState: storedChatState() });
      if (!result.ok || result.data.notice === null) return;
      markShownToday();
      showing.current = true;
      setThanks(false);
      setPaused(false);
      setNotice(result.data.notice);
    } catch {
      // Nothing to show: a notice is never worth an error.
    }
  }, []);

  // A page opened, something earned points, the chat finished answering.
  useEffect(() => {
    const timer = window.setTimeout(() => void ask(), AFTER_PAGE_MS);
    return () => window.clearTimeout(timer);
  }, [pathname, ask]);
  useEffect(() => {
    const timers: number[] = [];
    const later = (delay: number) => () => {
      timers.push(window.setTimeout(() => void ask(), delay));
    };
    const onInterest = later(AFTER_PAGE_MS);
    const onChatIdle = later(AFTER_CHAT_MS);
    window.addEventListener(INTEREST_EVENT, onInterest);
    window.addEventListener(CHAT_IDLE_EVENT, onChatIdle);
    return () => {
      window.removeEventListener(INTEREST_EVENT, onInterest);
      window.removeEventListener(CHAT_IDLE_EVENT, onChatIdle);
      timers.forEach((timer) => window.clearTimeout(timer));
    };
  }, [ask]);

  const hide = useCallback(() => {
    showing.current = false;
    setNotice(null);
    setThanks(false);
    setPending(false);
  }, []);

  // The 8 seconds (or the thank-you's 5), stopped while hovered or focused and started again in full after.
  useEffect(() => {
    if (notice === null || paused || pending) return;
    const timer = window.setTimeout(hide, thanks ? THANKS_SHOW_MS : NOTICE_SHOW_MS);
    return () => window.clearTimeout(timer);
  }, [notice, paused, pending, thanks, hide]);

  const answer = useCallback(
    async (choice: NoticeAnswerInput["answer"]) => {
      if (notice === null) return;
      const input = { kind: notice.kind, key: notice.key, answer: choice };
      if (choice !== "call_back") {
        hide();
        void answerInterestNoticeAction(input).catch(() => undefined);
        return;
      }
      setPending(true);
      try {
        const result = await answerInterestNoticeAction(input);
        setPending(false);
        if (result.ok) {
          setThanks(true);
          return;
        }
        hide();
        notify.error(errors(result.code));
      } catch {
        hide();
        notify.error(errors("INTERNAL"));
      }
    },
    [notice, hide, errors],
  );

  if (notice === null) return null;
  const question =
    notice.kind === "home"
      ? translate("questionOwner", { home: notice.name })
      : translate("questionBuilder", { home: notice.name });
  const thanksText =
    notice.poster === "agent" ? translate("thanksAgent") : translate("thanksBuilder");
  return (
    <InterestNotice
      question={question}
      callBackLabel={translate("callBack")}
      notNowLabel={translate("notNow")}
      closeLabel={closeLabel}
      thanks={thanks ? thanksText : null}
      pending={pending}
      onCallBack={() => void answer("call_back")}
      onNotNow={() => void answer("not_now")}
      onClose={() => (thanks ? hide() : void answer("close"))}
      onPause={() => setPaused(true)}
      onResume={() => setPaused(false)}
    />
  );
}
