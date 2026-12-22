"use client";

import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert } from "@/components/patterns/alert";
import { Button } from "@/components/ui/button";
import { Link } from "@/components/ui/link";
import { failureText, type Translator } from "@/i18n/failure-text";
import { formatDate } from "@/lib/format";
import { notify } from "@/lib/notify";
import type { ActionResult } from "@/types/action";
import type { ReraReview } from "./constants";
import type { ReraFollowUp, ReraFollowUps } from "./view";

const editAddress = (projectId: string) => `/admin/projects/${projectId}`;

type ReraFollowUpListsProps = {
  lists: ReraFollowUps;
  review: (input: { projectId: string; review: ReraReview }) => Promise<ActionResult<unknown>>;
};

/**
 * The admin's two RERA lists (ADR-253): numbers a builder added to a live project (mark checked, or send the project
 * back to Pending) and projects whose number is still awaited. An empty list is not drawn.
 */
export function ReraFollowUpLists({ lists, review }: ReraFollowUpListsProps) {
  const translate = useTranslations("admin.projects.rera");
  const everything = useTranslations() as unknown as Translator;
  const locale = useLocale();
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);

  const answer = async (line: ReraFollowUp, choice: ReraReview) => {
    if (busy) return;
    setBusy(`${line.id}:${choice}`);
    try {
      const result = await review({ projectId: line.id, review: choice });
      if (!result.ok) notify.error(failureText(everything, result));
      else {
        notify.success(
          choice === "checked"
            ? translate("checkedToast", { name: line.name })
            : translate("sentBackToast", { name: line.name }),
        );
      }
      router.refresh();
    } finally {
      setBusy(null);
    }
  };

  const about = (line: ReraFollowUp) => (
    <div className="flex min-w-0 flex-col">
      <Link href={editAddress(line.id)}>{line.name}</Link>
      <span className="text-small text-muted">
        {translate("builder", { name: line.builderName })}
      </span>
      {line.reraNumber === null ? null : (
        <span className="text-small">{translate("number", { number: line.reraNumber })}</span>
      )}
      {line.addedAt !== null ? (
        <span className="text-small text-muted">
          {translate("addedOn", { date: formatDate(locale, line.addedAt) })}
        </span>
      ) : line.appliedOn !== null ? (
        <span className="text-small text-muted">
          {translate("appliedOn", { date: formatDate(locale, line.appliedOn) })}
        </span>
      ) : null}
    </div>
  );

  return (
    <>
      {lists.toCheck.length === 0 ? null : (
        <Alert tone="warning" title={translate("checkTitle")}>
          <p>{translate("checkText")}</p>
          <ul className="mt-3 flex flex-col gap-3">
            {lists.toCheck.map((line) => (
              <li key={line.id} className="flex flex-wrap items-center justify-between gap-3">
                {about(line)}
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={busy === `${line.id}:checked`}
                    onClick={() => void answer(line, "checked")}
                  >
                    {translate("checked")}
                  </Button>
                  <Button
                    variant="danger-outline"
                    size="sm"
                    loading={busy === `${line.id}:send_back`}
                    onClick={() => void answer(line, "send_back")}
                  >
                    {translate("sendBack")}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </Alert>
      )}
      {lists.waiting.length === 0 ? null : (
        <Alert tone="info" title={translate("waitingTitle")}>
          <p>{translate("waitingText")}</p>
          <ul className="mt-3 flex flex-col gap-3">
            {lists.waiting.map((line) => (
              <li key={line.id}>{about(line)}</li>
            ))}
          </ul>
        </Alert>
      )}
    </>
  );
}
