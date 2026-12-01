import { BarList } from "@/components/patterns/bar-list";
import { ResponsiveTable } from "@/components/patterns/responsive-table";
import { StatTile } from "@/components/patterns/stat-tile";
import { Heading } from "@/components/ui/heading";
import { formatDate, formatPrice, type Translate } from "@/lib/format";
import type { ChatMeasures, NoMatchRow } from "./measures";

export type ChatMeasuresSectionProps = {
  measures: ChatMeasures;
  translate: Translate;
  locale: string;
};

/** The topic names the chat records (`src/features/ai-chat/endpoint/measures.ts`), each with its words. */
const TOPIC_KEYS: Readonly<Record<string, string>> = {
  enquiry: "admin.aiAssistant.measures.topic.enquiry",
  site_visit: "admin.aiAssistant.measures.topic.site_visit",
  home_search: "admin.aiAssistant.measures.topic.home_search",
  home_details: "admin.aiAssistant.measures.topic.home_details",
  project_search: "admin.aiAssistant.measures.topic.project_search",
  project_details: "admin.aiAssistant.measures.topic.project_details",
  compare: "admin.aiAssistant.measures.topic.compare",
  places: "admin.aiAssistant.measures.topic.places",
  builder: "admin.aiAssistant.measures.topic.builder",
  loan_emi: "admin.aiAssistant.measures.topic.loan_emi",
  web_question: "admin.aiAssistant.measures.topic.web_question",
  knowledge: "admin.aiAssistant.measures.topic.knowledge",
  jobs: "admin.aiAssistant.measures.topic.jobs",
  area_rates: "admin.aiAssistant.measures.topic.area_rates",
  localities: "admin.aiAssistant.measures.topic.localities",
  other: "admin.aiAssistant.measures.topic.other",
};

function topicLabel(translate: Translate, topic: string): string {
  const key = TOPIC_KEYS[topic];
  return key === undefined ? topic : translate(key);
}

/** A failed search in words: what was searched and its filters, such as "Projects · Porur · 3 BHK · up to ₹80 L". */
function noMatchLabel(
  translate: Translate,
  locale: string,
  filters: NoMatchRow["filters"],
): string {
  const parts: string[] = [
    translate(
      filters.tool === "search_projects"
        ? "admin.aiAssistant.measures.searched.projects"
        : "admin.aiAssistant.measures.searched.homes",
    ),
  ];
  for (const text of [filters.locality, filters.city, filters.status, filters.propertyType]) {
    if (text !== undefined) parts.push(text.replace(/_/gu, " "));
  }
  if (filters.listingType !== undefined) {
    parts.push(
      translate(
        filters.listingType === "rent"
          ? "admin.aiAssistant.measures.searched.rent"
          : "admin.aiAssistant.measures.searched.buy",
      ),
    );
  }
  if (filters.bhk !== undefined) {
    parts.push(translate("admin.aiAssistant.measures.searched.bhk", { count: filters.bhk }));
  }
  if (filters.maxPrice !== undefined) {
    parts.push(
      translate("admin.aiAssistant.measures.searched.upTo", {
        price: formatPrice(translate, locale, filters.maxPrice),
      }),
    );
  }
  return parts.join(" · ");
}

/**
 * How the AI chat is used, the last 30 days (owner, 29 Nov 2026, AI upgrade piece E): chats, how long they last, the
 * enquiries and site visits sent from the chat, the share of answers that failed, what people ask about, and the
 * searches that found nothing (by their filters: no message text is stored). Read through
 * `admin_ai_chat_measures()`, which refuses anyone but the super admin.
 */
export function ChatMeasuresSection({ measures, translate, locale }: ChatMeasuresSectionProps) {
  const words = (key: string, values?: Record<string, string | number>) =>
    translate(`admin.aiAssistant.measures.${key}`, values);
  const messages = measures.days.reduce((sum, day) => sum + day.messages, 0);
  const failed = measures.days.reduce((sum, day) => sum + day.failed, 0);
  const enquiries = measures.days.reduce((sum, day) => sum + day.enquiries, 0);
  const visits = measures.days.reduce((sum, day) => sum + day.siteVisits, 0);
  const number = new Intl.NumberFormat(locale === "ta" ? "ta-IN" : "en-IN", {
    maximumFractionDigits: 1,
  });
  const days = [...measures.days].reverse();
  return (
    <section className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <Heading as="h2" size="3">
          {words("title")}
        </Heading>
        <p className="text-small text-muted">{words("note")}</p>
      </div>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
        <StatTile label={words("chats")} value={number.format(measures.chats.count)} />
        <StatTile
          label={words("averageMinutes")}
          value={number.format(measures.chats.averageMinutes)}
        />
        <StatTile
          label={words("averageMessages")}
          value={number.format(measures.chats.averageMessages)}
        />
        <StatTile label={words("enquiries")} value={number.format(enquiries)} />
        <StatTile label={words("siteVisits")} value={number.format(visits)} />
        <StatTile
          label={words("failedShare")}
          value={messages === 0 ? "–" : `${number.format((failed / messages) * 100)}%`}
          note={words("failedNote")}
        />
      </div>

      {measures.days.length === 0 ? (
        <p className="text-body text-muted">{words("empty")}</p>
      ) : (
        <ResponsiveTable
          caption={words("byDay")}
          columns={[
            { id: "day", heading: words("day"), role: "main", nowrap: true },
            { id: "chats", heading: words("chats"), align: "end", nowrap: true },
            { id: "messages", heading: words("messages"), align: "end", nowrap: true },
            { id: "enquiries", heading: words("enquiries"), align: "end", nowrap: true },
            { id: "siteVisits", heading: words("siteVisits"), align: "end", nowrap: true },
            { id: "failed", heading: words("failed"), align: "end", nowrap: true },
          ]}
          rows={days.map((day) => ({
            id: day.day,
            cells: {
              day: formatDate(locale, `${day.day}T12:00:00+05:30`),
              chats: day.chats,
              messages: day.messages,
              enquiries: day.enquiries,
              siteVisits: day.siteVisits,
              failed: day.failed,
            },
          }))}
        />
      )}

      <div className="grid gap-8 lg:grid-cols-2">
        <div className="flex flex-col gap-3">
          <Heading as="h3" size="3">
            {words("topics")}
          </Heading>
          {measures.topics.length === 0 ? (
            <p className="text-body text-muted">{words("noTopics")}</p>
          ) : (
            <BarList
              title={words("topics")}
              locale={locale}
              rows={measures.topics.map((row) => ({
                id: row.topic,
                label: topicLabel(translate, row.topic),
                value: row.messages,
              }))}
            />
          )}
        </div>
        <div className="flex flex-col gap-3">
          <Heading as="h3" size="3">
            {words("noMatches")}
          </Heading>
          {measures.noMatches.length === 0 ? (
            <p className="text-body text-muted">{words("noNoMatches")}</p>
          ) : (
            <ResponsiveTable
              caption={words("noMatches")}
              columns={[
                { id: "search", heading: words("search"), role: "main" },
                { id: "times", heading: words("times"), align: "end", width: 18, nowrap: true },
              ]}
              rows={measures.noMatches.map((row, index) => ({
                id: `${index}`,
                cells: {
                  search: (
                    <span className="text-body text-ink">
                      {noMatchLabel(translate, locale, row.filters)}
                    </span>
                  ),
                  times: row.times,
                },
              }))}
            />
          )}
        </div>
      </div>
    </section>
  );
}
