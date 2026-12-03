import { useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Heading } from "@/components/ui/heading";
import { Text } from "@/components/ui/text";
import { formatDate, formatTime } from "@/lib/format";
import type { MyFeedbackView } from "./view";

const PANEL = "rounded-xl border border-line bg-surface p-6 shadow-card";

/**
 * Below the builder's message box (owner's change request, 3 Dec 2026): the messages they sent, newest 20 first, each
 * with when it was sent and whether the findsprop team has reviewed it ("Sent" or "Reviewed", with the day it was
 * reviewed). Read-only: there is no reply and no way to change a message. `items` is null when the list could not be
 * read; the message box above still works. It fetches nothing, so tests draw it with sample rows.
 */
export function MyFeedbackList({ items }: { items: readonly MyFeedbackView[] | null }) {
  const translate = useTranslations("builderPortal.feedback.mine");
  const locale = useLocale();
  const when = (date: string) =>
    `${formatDate(locale, date, "medium")}, ${formatTime(locale, date)}`;

  return (
    <section aria-labelledby="my-feedback-heading" className={PANEL}>
      <div className="mb-4 flex flex-col gap-1">
        <Heading as="h2" size="3" id="my-feedback-heading">
          {translate("title")}
        </Heading>
        <Text variant="small" tone="muted">
          {translate("intro")}
        </Text>
      </div>
      {items === null ? (
        <Text tone="muted">{translate("failed")}</Text>
      ) : items.length === 0 ? (
        <Text tone="muted">{translate("empty")}</Text>
      ) : (
        <ul className="flex flex-col gap-3">
          {items.map((item) => (
            <li
              key={item.id}
              className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-4"
            >
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={item.reviewedAt ? "success" : "neutral"}>
                  {translate(item.reviewedAt ? "state.reviewed" : "state.sent")}
                </Badge>
                <Text variant="small" tone="muted" as="span">
                  {translate("sentOn", { date: when(item.createdAt) })}
                </Text>
              </div>
              <Text className="whitespace-pre-wrap break-words">{item.message}</Text>
              {item.reviewedAt ? (
                <Text variant="small" tone="muted">
                  {translate("reviewedOn", { date: formatDate(locale, item.reviewedAt, "medium") })}
                </Text>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
