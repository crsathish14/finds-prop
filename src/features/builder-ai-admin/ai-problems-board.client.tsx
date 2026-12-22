"use client";

import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ConfirmDialog } from "@/components/patterns/confirm-dialog";
import { EmptyState } from "@/components/patterns/empty-state";
import { FormField } from "@/components/patterns/form-field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Heading } from "@/components/ui/heading";
import { Link } from "@/components/ui/link";
import { Text } from "@/components/ui/text";
import { Textarea } from "@/components/ui/textarea";
import { failureText, type Translator } from "@/i18n/failure-text";
import { formatDate, formatTime } from "@/lib/format";
import { notify } from "@/lib/notify";
import type { ActionResult } from "@/types/action";
import {
  ADMIN_AI_PROBLEMS_PATH,
  ADMIN_NOTE_MAX,
  PROBLEM_STATES,
  type ProblemState,
} from "./constants";
import type { AiProblemView } from "./view";

export type AiProblemsActions = {
  review: (input: {
    id: string;
    note: string;
    resolved: boolean;
  }) => Promise<ActionResult<unknown>>;
  remove: (input: { id: string }) => Promise<ActionResult<unknown>>;
};

/** What the chat filled, one line a box: the name of the box and its value as plain text. */
function filledLines(filled: Record<string, unknown>): string[] {
  return Object.entries(filled).map(([name, value]) => {
    const shown = Array.isArray(value) ? value.join(", ") : String(value ?? "");
    return `${name}: ${shown}`;
  });
}

/**
 * The super admin's "AI problems" page (builder posting plan PR 9, ADR-259): the chats builders reported, newest first.
 * Each shows the conversation as it was saved (phone numbers and email addresses already hidden), the boxes the AI
 * filled, a note field and a Resolved button, and when it will be deleted (30 days after the report). The filter
 * (open or all) lives in the address. The page is read again after a change, so it shows what the server holds.
 */
export function AiProblemsBoard({
  reports,
  state,
  actions,
}: {
  reports: AiProblemView[];
  state: ProblemState;
  actions: AiProblemsActions;
}) {
  const translate = useTranslations("admin.aiProblems");
  const everything = useTranslations() as unknown as Translator;
  const locale = useLocale();
  const router = useRouter();
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);

  const noteOf = (report: AiProblemView) => notes[report.id] ?? report.adminNote ?? "";
  const when = (iso: string) => `${formatDate(locale, iso, "medium")}, ${formatTime(locale, iso)}`;

  const review = async (report: AiProblemView, resolved: boolean) => {
    if (saving) return;
    setSaving(report.id);
    try {
      const result = await actions.review({ id: report.id, note: noteOf(report), resolved });
      if (!result.ok) {
        notify.error(failureText(everything, result));
        return;
      }
      notify.success(translate(resolved ? "toast.resolved" : "toast.saved"));
    } finally {
      setSaving(null);
      router.refresh();
    }
  };

  const remove = async (id: string) => {
    setSaving(id);
    try {
      const result = await actions.remove({ id });
      if (!result.ok) {
        notify.error(failureText(everything, result));
        return;
      }
      notify.success(translate("toast.deleted"));
    } finally {
      setSaving(null);
      setDeleting(null);
      router.refresh();
    }
  };

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Heading as="h1" size="1">
          {translate("title")}
        </Heading>
        <Text tone="muted">{translate("intro")}</Text>
      </div>
      <nav aria-label={translate("filterLabel")} className="flex flex-wrap gap-2">
        {PROBLEM_STATES.map((one) => (
          <Link
            key={one}
            href={
              one === "open" ? ADMIN_AI_PROBLEMS_PATH : `${ADMIN_AI_PROBLEMS_PATH}?state=${one}`
            }
            aria-current={one === state ? "page" : undefined}
            className={
              one === state
                ? "rounded-pill bg-primary px-4 py-2 text-small text-on-primary no-underline"
                : "rounded-pill border border-line-strong px-4 py-2 text-small text-ink no-underline"
            }
          >
            {translate(one === "open" ? "filter.open" : "filter.all")}
          </Link>
        ))}
      </nav>
      {reports.length === 0 ? (
        <EmptyState
          title={translate(state === "open" ? "empty.open.title" : "empty.all.title")}
          description={translate(state === "open" ? "empty.open.text" : "empty.all.text")}
        />
      ) : (
        <ul className="flex flex-col gap-4">
          {reports.map((report) => {
            const resolved = report.resolvedAt !== null;
            const lines = filledLines(report.filled);
            return (
              <li
                key={report.id}
                className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-5 shadow-card"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <Text variant="title" as="span">
                    {report.builderName ?? translate("team")}
                  </Text>
                  {report.projectName !== null ? (
                    <Text tone="muted" as="span">
                      {report.projectName}
                    </Text>
                  ) : null}
                  <Badge tone={resolved ? "success" : "warning"}>
                    {translate(resolved ? "state.resolved" : "state.open")}
                  </Badge>
                  <Text variant="small" tone="muted" as="span">
                    {translate("reportedOn", { when: when(report.createdAt) })}
                  </Text>
                  <Text variant="small" tone="muted" as="span">
                    {translate("deletedOn", {
                      when: formatDate(locale, report.expiresAt, "medium"),
                    })}
                  </Text>
                </div>
                <ol className="flex flex-col gap-2" aria-label={translate("conversation")}>
                  {report.messages.map((message, index) => (
                    <li
                      // The saved copy has no ids; the order is the identity.
                      key={`${report.id}-${index}`}
                      className="flex flex-col gap-1 rounded-lg border border-line bg-surface-sunken px-4 py-3"
                    >
                      <Text variant="small" tone="muted" as="span">
                        {translate(message.role === "builder" ? "role.builder" : "role.ai")}
                      </Text>
                      <Text className="whitespace-pre-wrap break-words">{message.text}</Text>
                    </li>
                  ))}
                </ol>
                {lines.length > 0 ? (
                  <div className="flex flex-col gap-1">
                    <Text variant="small" tone="muted">
                      {translate("filled")}
                    </Text>
                    <ul className="flex flex-col gap-1">
                      {lines.map((line) => (
                        <li key={line} className="text-small break-words">
                          {line}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                <FormField
                  label={translate("note")}
                  hint={translate("noteHint", { max: ADMIN_NOTE_MAX })}
                >
                  <Textarea
                    value={noteOf(report)}
                    onChange={(event) =>
                      setNotes((now) => ({ ...now, [report.id]: event.target.value }))
                    }
                    maxLength={ADMIN_NOTE_MAX}
                    rows={3}
                  />
                </FormField>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="primary"
                    size="sm"
                    loading={saving === report.id}
                    disabled={saving !== null}
                    onClick={() => void review(report, !resolved)}
                  >
                    {translate(resolved ? "reopen" : "resolve")}
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={saving !== null}
                    onClick={() => void review(report, resolved)}
                  >
                    {translate("saveNote")}
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    disabled={saving !== null}
                    onClick={() => setDeleting(report.id)}
                  >
                    {translate("delete")}
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => {
          if (!open) setDeleting(null);
        }}
        title={translate("deleteDialog.title")}
        description={translate("deleteDialog.text")}
        confirmLabel={translate("deleteDialog.confirm")}
        cancelLabel={translate("deleteDialog.cancel")}
        loading={saving !== null && saving === deleting}
        onConfirm={() => {
          if (deleting !== null) void remove(deleting);
        }}
      />
    </div>
  );
}
