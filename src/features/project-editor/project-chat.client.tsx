"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { ChatAssistantMessage } from "@/components/domain/chat-assistant-message";
import { ChatComposer } from "@/components/domain/chat-composer.client";
import { ChatStatusLine } from "@/components/domain/chat-status-line";
import { ChatThread } from "@/components/domain/chat-thread";
import { ChatUserBubble } from "@/components/domain/chat-user-bubble";
import type { ProjectFieldName, ProjectFieldValues } from "@/components/domain/project-fields";
import { Alert } from "@/components/patterns/alert";
import { ConfirmDialog } from "@/components/patterns/confirm-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { trackAnalyticsEvent } from "@/features/analytics";
import { notify } from "@/lib/notify";
import type { ActionResult } from "@/types/action";
import {
  CHAT_HISTORY_MAX,
  CHAT_MESSAGE_MAX,
  type ChatBox,
  type ChatDone,
  type ChatTurnInput,
  type ReportProblemInput,
} from "./ai-chat-schema";
import { EMPTY_PROJECT_VALUES, reconcile } from "./form";
import { useWizardWords, type WizardWords } from "./wizard-words.client";

/**
 * What the chat panel needs from the page: the server actions (builder or admin versions) and what to do when the
 * person opens the steps. `deleteReports` is for the builder only: it deletes every report they sent.
 */
export type ProjectChatProps = {
  turn: (input: ChatTurnInput) => Promise<ActionResult<ChatDone>>;
  report: (input: ReportProblemInput) => Promise<ActionResult<unknown>>;
  deleteReports?: ((input: Record<string, never>) => Promise<ActionResult<unknown>>) | undefined;
  /** Opens the steps with the boxes the chat filled; `marks` are the boxes to show as "Check this". */
  onOpen: (values: ProjectFieldValues, marks: ProjectFieldName[]) => void;
};

type Message = {
  id: string;
  role: "builder" | "ai";
  text: string;
  /** The boxes this answer filled, shown as "What I understood". */
  filled?: ProjectFieldName[];
  /** The page's own words, not the model's: they are not sent back with the next turn. */
  fixed?: boolean;
};
type Notice = "none" | "failed" | "full" | "limit" | "blocked";

/** The words for a box's value: a tapped choice shows its label, the rest is shown as it was typed. */
function valueText(
  words: WizardWords,
  name: ProjectFieldName,
  value: string | (string | number)[],
) {
  if (Array.isArray(value)) return value.join(", ");
  const options = words.options;
  const labelled: Partial<Record<ProjectFieldName, string | undefined>> = {
    projectType: options.projectType[value as "residential" | "commercial"],
    propertyType: options.propertyType[value],
    offerType: options.offerType[value as "sale" | "rent"],
    saleType: options.saleType[value as "new" | "resale"],
    plotStatus: options.plotStatus[value as "investment" | "ready_to_build"],
    villaType: options.villaType[value as "duplex" | "row_house" | "individual"],
    priceType: options.priceType[value]?.label,
    projectStatus: options.status[value as "new_launch" | "under_construction" | "ready_to_move"],
    reraStatus: options.rera[value as "registered" | "applied" | "not_applicable"],
  };
  return labelled[name] ?? value;
}

/** The buttons for the box the reply asks about carry the same words as the steps' own choices. */
function choiceText(words: WizardWords, box: ChatBox, value: string): string {
  return String(valueText(words, box, value));
}

/**
 * The chat that fills a new project (builder posting plan, PR 9, ADR-259). It sits on the start screen: the builder
 * answers in their own words (English or Tamil), the model reads each answer and the page keeps the boxes. Nothing is
 * saved here and nothing is sent: "Open the steps" opens the wizard with the boxes filled and marked "Check this", the
 * same way the pasted-text fill-in does. The conversation lives in this page only; it is sent to the server for one
 * reason, when the builder presses "Report a problem" (masked, kept 30 days, read by the super admin only).
 */
export function ProjectChat({ turn, report, deleteReports, onOpen }: ProjectChatProps) {
  const words = useTranslations("builderPortal.postProject.ai.chat");
  const wizardWords = useWizardWords();
  const [chatId] = useState(() => crypto.randomUUID());
  const [messages, setMessages] = useState<Message[]>(() => [
    { id: "first", role: "ai", text: "", fixed: true },
  ]);
  const [values, setValues] = useState<ProjectFieldValues>(EMPTY_PROJECT_VALUES);
  const [touched, setTouched] = useState<ProjectFieldName[]>([]);
  const [asking, setAsking] = useState<ChatBox | null>(null);
  const [choices, setChoices] = useState<readonly string[]>([]);
  const [complete, setComplete] = useState(false);
  const [notice, setNotice] = useState<Notice>("none");
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [sendingReport, setSendingReport] = useState(false);
  const [reported, setReported] = useState(false);
  // One turn at a time, even before the screen has redrawn: a double press is one paid call.
  const working = useRef(false);
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottom.current?.scrollIntoView?.({ block: "nearest" });
  }, [messages.length, busy]);

  const stopped = notice === "full" || notice === "limit" || notice === "blocked";

  const send = async (typed: string) => {
    const text = typed.trim().slice(0, CHAT_MESSAGE_MAX);
    if (working.current || text === "" || stopped) return;
    working.current = true;
    setBusy(true);
    setNotice("none");
    setDraft("");
    const history = messages
      .filter((one) => one.fixed !== true && one.text !== "")
      .slice(-CHAT_HISTORY_MAX)
      .map((one) => ({ role: one.role, text: one.text.slice(0, CHAT_MESSAGE_MAX) }));
    const mine: Message = { id: crypto.randomUUID(), role: "builder", text };
    setMessages((all) => [...all, mine]);
    const fail = (kind: Notice) => {
      // The message was not answered: take it out of the conversation and give the text back to be sent again.
      setMessages((all) => all.filter((one) => one.id !== mine.id));
      setDraft(text);
      setNotice(kind);
    };
    try {
      const result = await turn({
        chatId,
        messageKey: crypto.randomUUID(),
        message: text,
        history,
        values: values as unknown as ChatTurnInput["values"],
        touched,
      });
      if (!result.ok) {
        trackAnalyticsEvent("builder_ai_chat", { result: result.code });
        fail(result.code === "RATE_LIMITED" ? "limit" : "failed");
        return;
      }
      const done = result.data;
      trackAnalyticsEvent("builder_ai_chat", { result: done.status, boxes: done.marks.length });
      if (done.status === "chat_full") return fail("full");
      if (done.status === "limit") return fail("limit");
      if (done.status === "blocked") return fail("blocked");
      if (done.status !== "ok") return fail("failed");
      const next = reconcile({ ...values, ...done.values } as ProjectFieldValues);
      setValues(next);
      setTouched((all) => [...new Set([...all, ...done.marks])]);
      setAsking(done.asking);
      setChoices(done.choices);
      setComplete(done.complete);
      setMessages((all) => [
        ...all,
        {
          id: crypto.randomUUID(),
          role: "ai",
          text: done.reply === "" ? words("noReply") : done.reply,
          filled: done.marks,
        },
      ]);
    } catch {
      fail("failed");
    } finally {
      working.current = false;
      setBusy(false);
    }
  };

  const sendReport = async () => {
    if (sendingReport) return;
    setSendingReport(true);
    try {
      const filled: Record<string, string | (string | number)[]> = {};
      for (const name of touched) {
        const value = values[name];
        if (name !== "contactPhone" && value !== undefined) filled[name] = value;
      }
      const result = await report({
        chatId,
        projectId: null,
        messages: messages
          .filter((one) => one.text !== "")
          .slice(-60)
          .map((one) => ({ role: one.role, text: one.text.slice(0, 2000) })),
        filled,
      });
      if (result.ok) {
        setReported(true);
        setReporting(false);
        notify.success(words("report.doneTitle"), { description: words("report.doneText") });
      } else {
        notify.error(words("report.failed"));
      }
    } catch {
      notify.error(words("report.failed"));
    } finally {
      setSendingReport(false);
    }
  };

  const removeReports = async () => {
    if (deleteReports === undefined) return;
    try {
      const result = await deleteReports({});
      if (result.ok) {
        setReported(false);
        notify.success(words("report.deleted"));
      } else {
        notify.error(words("report.failed"));
      }
    } catch {
      notify.error(words("report.failed"));
    }
  };

  const last = messages[messages.length - 1];
  const showChoices =
    !busy && !stopped && asking !== null && choices.length > 0 && last?.role === "ai";
  const noticeWords =
    notice === "failed"
      ? { title: words("failed.title"), text: words("failed.text") }
      : notice === "full"
        ? { title: words("full.title"), text: words("full.text") }
        : notice === "limit"
          ? { title: words("limit.title"), text: words("limit.text") }
          : notice === "blocked"
            ? { title: words("blocked.title"), text: words("blocked.text") }
            : null;
  const noticeBox =
    noticeWords === null ? null : (
      <Alert tone={notice === "failed" ? "warning" : "info"} title={noticeWords.title}>
        {noticeWords.text}
      </Alert>
    );

  return (
    <div className="flex flex-col gap-5">
      <ChatThread>
        {messages.map((one) =>
          one.role === "builder" ? (
            <ChatUserBubble key={one.id}>{one.text}</ChatUserBubble>
          ) : (
            <ChatAssistantMessage key={one.id}>
              <p>{one.fixed === true ? words("first") : one.text}</p>
              {one.filled !== undefined && one.filled.length > 0 ? (
                <div className="mt-3 flex flex-col gap-2 rounded-lg border border-line bg-surface p-3">
                  <p className="text-small font-bold text-ink">{words("understood")}</p>
                  <ul className="flex flex-col gap-1 text-small">
                    {one.filled.map((name) => (
                      <li key={name} className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold">{wizardWords.fieldLabels[name]}:</span>
                        <span className="[overflow-wrap:anywhere]">
                          {valueText(wizardWords, name, values[name])}
                        </span>
                        <Badge tone="warning">{words("checkThis")}</Badge>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </ChatAssistantMessage>
          ),
        )}
        {busy ? (
          <ChatAssistantMessage streaming status={<ChatStatusLine text={words("thinking")} />}>
            {null}
          </ChatAssistantMessage>
        ) : null}
      </ChatThread>
      <div ref={bottom} />
      {showChoices && asking !== null ? (
        <div className="flex flex-wrap gap-2">
          {choices.map((choice) => {
            const label = choiceText(wizardWords, asking, choice);
            return (
              <Button key={choice} variant="secondary" size="sm" onClick={() => void send(label)}>
                {label}
              </Button>
            );
          })}
        </div>
      ) : null}
      {complete ? (
        <Alert tone="success" title={words("complete.title")}>
          {words("complete.text")}
        </Alert>
      ) : null}
      {noticeBox}
      <ChatComposer
        value={draft}
        onChange={setDraft}
        onSend={() => void send(draft)}
        maxLength={CHAT_MESSAGE_MAX}
        busy={busy}
        disabled={stopped}
      />
      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant={complete ? "primary" : "secondary"}
          disabled={touched.length === 0 || busy}
          onClick={() => onOpen(values, touched)}
        >
          {words("open")}
        </Button>
        {messages.length > 1 ? (
          <Button variant="ghost" size="sm" disabled={reported} onClick={() => setReporting(true)}>
            {words("report.button")}
          </Button>
        ) : null}
        {reported && deleteReports !== undefined ? (
          <Button variant="ghost" size="sm" onClick={() => void removeReports()}>
            {words("report.delete")}
          </Button>
        ) : null}
      </div>
      <ConfirmDialog
        open={reporting}
        onOpenChange={setReporting}
        tone="info"
        title={words("report.title")}
        description={words("report.text")}
        confirmLabel={words("report.confirm")}
        cancelLabel={words("report.cancel")}
        loading={sendingReport}
        onConfirm={() => void sendReport()}
      />
    </div>
  );
}
