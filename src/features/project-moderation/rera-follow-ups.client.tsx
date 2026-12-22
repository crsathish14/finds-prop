"use client";

import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  ReraFollowUpAlerts,
  type ReraAnswer,
  type ReraFollowUpRow,
} from "@/components/domain/rera-follow-up-alerts";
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
 * back to Pending) and projects whose number is still awaited. An empty list is not drawn. The look is the shared
 * `ReraFollowUpAlerts`, shown in the Design Lab "Builder admin" board.
 */
export function ReraFollowUpLists({ lists, review }: ReraFollowUpListsProps) {
  const translate = useTranslations("admin.projects.rera");
  const everything = useTranslations() as unknown as Translator;
  const locale = useLocale();
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);

  const answer = async (id: string, choice: ReraAnswer) => {
    if (busy) return;
    const line = [...lists.toCheck, ...lists.waiting].find((candidate) => candidate.id === id);
    if (!line) return;
    setBusy(`${id}:${choice}`);
    try {
      const result = await review({ projectId: id, review: choice });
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

  const rowOf = (line: ReraFollowUp): ReraFollowUpRow => ({
    id: line.id,
    name: line.name,
    href: editAddress(line.id),
    builder: translate("builder", { name: line.builderName }),
    ...(line.reraNumber === null
      ? {}
      : { number: translate("number", { number: line.reraNumber }) }),
    ...(line.addedAt !== null
      ? { date: translate("addedOn", { date: formatDate(locale, line.addedAt) }) }
      : line.appliedOn !== null
        ? { date: translate("appliedOn", { date: formatDate(locale, line.appliedOn) }) }
        : {}),
  });

  return (
    <ReraFollowUpAlerts
      toCheck={lists.toCheck.map(rowOf)}
      waiting={lists.waiting.map(rowOf)}
      busy={busy}
      onAnswer={(id, choice) => void answer(id, choice)}
      words={{
        checkTitle: translate("checkTitle"),
        checkText: translate("checkText"),
        waitingTitle: translate("waitingTitle"),
        waitingText: translate("waitingText"),
        checked: translate("checked"),
        sendBack: translate("sendBack"),
      }}
    />
  );
}
