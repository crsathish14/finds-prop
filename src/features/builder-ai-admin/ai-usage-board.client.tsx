"use client";

import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { EmptyState } from "@/components/patterns/empty-state";
import { Alert } from "@/components/patterns/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Heading } from "@/components/ui/heading";
import { Link } from "@/components/ui/link";
import { Text } from "@/components/ui/text";
import { failureText, type Translator } from "@/i18n/failure-text";
import { formatDate, formatTime } from "@/lib/format";
import { notify } from "@/lib/notify";
import type { ActionResult } from "@/types/action";
import { ADMIN_AI_USAGE_PATH, BUSY_HOUR_ALERT, USAGE_WINDOWS, type UsageWindow } from "./constants";
import type { AiUsageView } from "./view";

export type AiUsageActions = {
  block: (input: { builderId: string; blocked: boolean }) => Promise<ActionResult<unknown>>;
};

/** One person's estimated cost in US dollars, worked out from the tokens (never a bill); handed in by the page. */
export type AiUsageRow = AiUsageView & { costUsd: number };

/**
 * The super admin's "AI usage" page (builder posting plan PR 9, ADR-259): who used the builder AI in the last day, week
 * or month, most calls first. It shows numbers and stop reasons only (the table holds no message text): calls, chats,
 * the busiest hour, the estimated cost, why calls stopped (the chat's 30-call limit, the day's count, a block, a
 * timeout, a provider error), and a button to stop the AI for one builder. A builder with more than 30 calls in one
 * hour is flagged. A developer finds the cause from the report of the chat, not from this screen.
 */
export function AiUsageBoard({
  rows,
  hours,
  actions,
}: {
  rows: AiUsageRow[];
  hours: UsageWindow;
  actions: AiUsageActions;
}) {
  const translate = useTranslations("admin.aiUsage");
  const everything = useTranslations() as unknown as Translator;
  const locale = useLocale();
  const router = useRouter();
  const [saving, setSaving] = useState<string | null>(null);

  const reasonText = (reason: string): string => {
    switch (reason) {
      case "chat_cap":
        return translate("reasons.chat_cap");
      case "daily_count":
        return translate("reasons.daily_count");
      case "builder_blocked":
        return translate("reasons.builder_blocked");
      case "timeout":
        return translate("reasons.timeout");
      case "rate_limited":
        return translate("reasons.rate_limited");
      case "unavailable":
        return translate("reasons.unavailable");
      case "interrupted":
        return translate("reasons.interrupted");
      case "refused":
        return translate("reasons.refused");
      case "rejected":
        return translate("reasons.rejected");
      case "bad_answer":
        return translate("reasons.bad_answer");
      case "thrown":
        return translate("reasons.thrown");
      default:
        return reason;
    }
  };

  const toggle = async (row: AiUsageRow) => {
    if (saving || row.builderId === null) return;
    setSaving(row.userId);
    try {
      const result = await actions.block({ builderId: row.builderId, blocked: !row.blocked });
      if (!result.ok) {
        notify.error(failureText(everything, result));
        return;
      }
      notify.success(translate(row.blocked ? "toast.unblocked" : "toast.blocked"));
    } finally {
      setSaving(null);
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
      <nav aria-label={translate("windowLabel")} className="flex flex-wrap gap-2">
        {USAGE_WINDOWS.map((one) => (
          <Link
            key={one}
            href={
              one === USAGE_WINDOWS[0] ? ADMIN_AI_USAGE_PATH : `${ADMIN_AI_USAGE_PATH}?hours=${one}`
            }
            aria-current={one === hours ? "page" : undefined}
            className={
              one === hours
                ? "rounded-pill bg-primary px-4 py-2 text-small text-on-primary no-underline"
                : "rounded-pill border border-line-strong px-4 py-2 text-small text-ink no-underline"
            }
          >
            {translate(one === 24 ? "window.day" : one === 168 ? "window.week" : "window.month")}
          </Link>
        ))}
      </nav>
      {rows.length === 0 ? (
        <EmptyState title={translate("empty.title")} description={translate("empty.text")} />
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((row) => {
            const reasons = Object.entries(row.reasons).sort(
              (first, second) => second[1] - first[1],
            );
            const busy = (row.busiestHour ?? 0) > BUSY_HOUR_ALERT;
            return (
              <li
                key={row.userId}
                className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-5 shadow-card"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <Text variant="title" as="span">
                    {row.builderName ?? translate("team")}
                  </Text>
                  {row.blocked ? <Badge tone="danger">{translate("blocked")}</Badge> : null}
                  {busy ? (
                    <Badge tone="warning">{translate("busy", { count: BUSY_HOUR_ALERT })}</Badge>
                  ) : null}
                  {row.lastAt !== null ? (
                    <Text variant="small" tone="muted" as="span">
                      {translate("lastUse", {
                        when: `${formatDate(locale, row.lastAt, "medium")}, ${formatTime(locale, row.lastAt)}`,
                      })}
                    </Text>
                  ) : null}
                </div>
                <dl className="grid grid-cols-2 gap-3 md:grid-cols-5">
                  <Figure label={translate("calls")} value={String(row.calls)} />
                  <Figure
                    label={translate("split")}
                    value={translate("splitValue", { fills: row.fillCalls, chats: row.chats })}
                  />
                  <Figure label={translate("busiestHour")} value={String(row.busiestHour ?? 0)} />
                  <Figure label={translate("badEndings")} value={String(row.badEndings)} />
                  <Figure label={translate("cost")} value={`$${row.costUsd.toFixed(2)}`} />
                </dl>
                {reasons.length > 0 ? (
                  <ul className="flex flex-wrap gap-2" aria-label={translate("reasonsLabel")}>
                    {reasons.map(([reason, count]) => (
                      <li key={reason}>
                        <Badge tone="neutral">{`${reasonText(reason)} · ${count}`}</Badge>
                      </li>
                    ))}
                  </ul>
                ) : null}
                {row.builderId !== null ? (
                  <div>
                    <Button
                      variant={row.blocked ? "primary" : "secondary"}
                      size="sm"
                      loading={saving === row.userId}
                      disabled={saving !== null}
                      onClick={() => void toggle(row)}
                    >
                      {translate(row.blocked ? "unblock" : "block")}
                    </Button>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
      <Alert tone="info">{translate("note")}</Alert>
    </div>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-small text-muted">{label}</dt>
      <dd className="text-body font-medium text-ink tabular-nums">{value}</dd>
    </div>
  );
}
