"use client";

import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  BuyerInterestList,
  type InterestGroup,
  type InterestRow,
} from "@/components/domain/buyer-interest-list";
import { EmptyState } from "@/components/patterns/empty-state";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/patterns/tabs";
import { Heading } from "@/components/ui/heading";
import { Text } from "@/components/ui/text";
import { formatDate } from "@/lib/format";
import { notify } from "@/lib/notify";
import type { ActionResult } from "@/types/action";
import type {
  BuyerInterestDbRow,
  CloseInterestInput,
  ShareInterestInput,
  ShareOutcome,
} from "./schemas";

export const BUYER_INTEREST_PATH = "/admin/buyer-interest";

/** A share can be sent only while all of these hold; the database checks them again (ADR-226). */
const WEEK_MAX = 3;
const DIRECT_ENQUIRY_DAYS = 30;

export type BuyerInterestActions = {
  share: (input: ShareInterestInput) => Promise<ActionResult<{ outcome: ShareOutcome }>>;
  close: (
    input: CloseInterestInput,
  ) => Promise<ActionResult<{ closed: boolean } | { outcome: "not_found" }>>;
};

type Translate = ReturnType<typeof useTranslations<"admin.buyerInterest">>;

const rowId = (row: BuyerInterestDbRow) => `${row.user_id}:${row.target_kind}:${row.target_key}`;

/** Why Send to builder cannot be pressed for this row, or null when it can. */
export function sendBlockedBy(
  row: BuyerInterestDbRow,
  now: number,
): "shared" | "enquired" | "noConsent" | "weekLimit" | null {
  if (row.shared_at !== null) return "shared";
  if (
    row.enquired_at !== null &&
    now - Date.parse(row.enquired_at) < DIRECT_ENQUIRY_DAYS * 24 * 60 * 60 * 1000
  ) {
    return "enquired";
  }
  if (!row.opted_in && row.call_back_at === null) return "noConsent";
  if (row.shared_this_week >= WEEK_MAX) return "weekLimit";
  return null;
}

function reasonText(translate: Translate, reason: NonNullable<ReturnType<typeof sendBlockedBy>>) {
  switch (reason) {
    case "shared":
      return translate("reasons.shared");
    case "enquired":
      return translate("reasons.enquired");
    case "noConsent":
      return translate("reasons.noConsent");
    case "weekLimit":
      return translate("reasons.weekLimit");
  }
}

function outcomeText(translate: Translate, outcome: ShareOutcome, builder: string): string {
  switch (outcome) {
    case "shared":
      return translate("outcomes.shared", { builder });
    case "already_shared":
      return translate("outcomes.alreadyShared");
    case "enquired_directly":
      return translate("outcomes.enquiredDirectly");
    case "no_consent":
      return translate("outcomes.noConsent");
    case "week_limit":
      return translate("outcomes.weekLimit");
    case "no_name":
      return translate("outcomes.noName");
    case "no_phone":
      return translate("outcomes.noPhone");
    case "not_found":
      return translate("outcomes.notFound");
  }
}

function earnedText(translate: Translate, earned: Record<string, number>): string {
  const parts: string[] = [];
  const add = (key: string, words: (points: number) => string) => {
    const points = earned[key];
    if (points !== undefined && points > 0) parts.push(words(points));
  };
  add("details", (points) => translate("earned.details", { points }));
  add("page_view", (points) => translate("earned.pageView", { points }));
  add("emi", (points) => translate("earned.emi", { points }));
  add("compare", (points) => translate("earned.compare", { points }));
  add("builder", (points) => translate("earned.builder", { points }));
  add("saved", (points) => translate("earned.saved", { points }));
  add("visit_days", (points) => translate("earned.visitDays", { points }));
  add("came_back", (points) => translate("earned.cameBack", { points }));
  return parts.join(" · ");
}

/**
 * The admin's Buyer interest page (ADR-226): Open and Closed tabs in the address, rows grouped by builder or agent with
 * the groups that hold a call back first and, inside a group, the call backs first. Send to builder opens a note box;
 * Dismiss moves a row to Closed and Restore brings it back. After each change the page is read again.
 */
export function BuyerInterestBoard({
  tab,
  rows,
  actions,
  now,
}: {
  tab: "open" | "closed";
  rows: readonly BuyerInterestDbRow[];
  actions: BuyerInterestActions;
  /** The time the rows were read, in milliseconds (the "last 30 days" rule for a direct enquiry). */
  now: number;
}) {
  const translate = useTranslations("admin.buyerInterest");
  const errors = useTranslations("errors");
  const locale = useLocale();
  const router = useRouter();
  const [noteFor, setNoteFor] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const date = (iso: string) => formatDate(locale, iso);

  const send = async (row: BuyerInterestDbRow) => {
    setBusy(rowId(row));
    try {
      const result = await actions.share({
        userId: row.user_id,
        kind: row.target_kind,
        key: row.target_key,
        ...(note.trim() ? { note: note.trim() } : {}),
      });
      if (!result.ok) {
        notify.error(errors(result.code));
        return;
      }
      const text = outcomeText(translate, result.data.outcome, row.builder_name);
      if (result.data.outcome === "shared") notify.success(text);
      else notify.error(text);
      setNoteFor(null);
      setNote("");
      router.refresh();
    } catch {
      notify.error(errors("INTERNAL"));
    } finally {
      setBusy(null);
    }
  };

  const toggle = async (row: BuyerInterestDbRow) => {
    setBusy(rowId(row));
    try {
      const result = await actions.close({
        userId: row.user_id,
        kind: row.target_kind,
        key: row.target_key,
        closed: tab === "open",
      });
      if (!result.ok) {
        notify.error(errors(result.code));
        return;
      }
      notify.success(
        "outcome" in result.data
          ? translate("outcomes.notFound")
          : result.data.closed
            ? translate("outcomes.closed")
            : translate("outcomes.restored"),
      );
      router.refresh();
    } catch {
      notify.error(errors("INTERNAL"));
    } finally {
      setBusy(null);
    }
  };

  const toRow = (row: BuyerInterestDbRow): InterestRow => {
    const id = rowId(row);
    const blocked = sendBlockedBy(row, now);
    const tags: InterestRow["tags"] = [];
    if (row.call_back_at !== null) {
      tags.push({
        label: translate("callBack", { date: date(row.call_back_at) }),
        tone: "warning",
      });
    }
    tags.push(
      row.opted_in
        ? { label: translate("optedIn"), tone: "success" }
        : { label: translate("notOptedIn"), tone: "neutral" },
    );
    if (row.enquired_at !== null) {
      tags.push({ label: translate("enquired", { date: date(row.enquired_at) }), tone: "info" });
    }
    if (row.shared_at !== null) {
      tags.push({ label: translate("shared", { date: date(row.shared_at) }), tone: "outline" });
    }
    return {
      id,
      customer: row.customer_name?.trim() || translate("noName"),
      home: row.target_name,
      points: translate("points", { count: row.points }),
      earned: earnedText(translate, row.earned),
      tags,
      week: translate("week", { count: row.shared_this_week }),
      ...(tab === "open"
        ? {
            send: {
              label: translate("send"),
              disabled: blocked !== null || busy !== null,
              ...(blocked === null ? {} : { reason: reasonText(translate, blocked) }),
              onClick: () => {
                setNote("");
                setNoteFor(id);
              },
            },
          }
        : {}),
      note:
        noteFor === id
          ? {
              label: translate("note.label"),
              value: note,
              onChange: setNote,
              submitLabel: translate("note.submit"),
              cancelLabel: translate("note.cancel"),
              onSubmit: () => void send(row),
              onCancel: () => setNoteFor(null),
              pending: busy === id,
            }
          : null,
      toggle: {
        label: tab === "open" ? translate("dismiss") : translate("restore"),
        onClick: () => void toggle(row),
        pending: busy === id,
      },
    };
  };

  // Groups by builder or agent; the ones with a call back first, and the call backs first inside each.
  const byBuilder = new Map<string, BuyerInterestDbRow[]>();
  for (const row of rows)
    byBuilder.set(row.builder_id, [...(byBuilder.get(row.builder_id) ?? []), row]);
  const callBackFirst = (list: BuyerInterestDbRow[]) =>
    [...list].sort(
      (first, second) => Number(second.call_back_at !== null) - Number(first.call_back_at !== null),
    );
  const groups: InterestGroup[] = [...byBuilder.entries()]
    .map(([builderId, list]) => ({ builderId, list: callBackFirst(list) }))
    .sort(
      (first, second) =>
        Number(second.list[0]?.call_back_at != null) - Number(first.list[0]?.call_back_at != null),
    )
    .map(({ builderId, list }) => ({
      id: builderId,
      title: list[0]?.builder_name ?? "",
      ...(list[0]?.builder_kind === "agent" ? { tag: translate("agent") } : {}),
      rows: list.map(toRow),
    }));

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Heading as="h1" size="1">
          {translate("title")}
        </Heading>
        <Text tone="muted">{translate("intro")}</Text>
      </div>
      <Tabs
        value={tab}
        onValueChange={(value) =>
          router.push(
            value === "closed" ? `${BUYER_INTEREST_PATH}?tab=closed` : BUYER_INTEREST_PATH,
          )
        }
      >
        <TabsList aria-label={translate("tabs.label")}>
          <TabsTrigger value="open">{translate("tabs.open")}</TabsTrigger>
          <TabsTrigger value="closed">{translate("tabs.closed")}</TabsTrigger>
        </TabsList>
        <TabsContent value={tab} className="flex flex-col gap-4 pt-4">
          {groups.length === 0 ? (
            <EmptyState
              title={tab === "open" ? translate("empty.openTitle") : translate("empty.closedTitle")}
              description={translate("empty.text")}
            />
          ) : (
            <BuyerInterestList label={translate("listLabel")} groups={groups} />
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
