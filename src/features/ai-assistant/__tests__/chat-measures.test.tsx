// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import messages from "@/i18n/messages/en.json";
import type { Translate } from "@/lib/format";
import { renderWithMessages } from "../../../../tests/render-intl";
import { ChatMeasuresSection } from "../chat-measures";
import type { ChatMeasures } from "../measures";

// UT-ai-chat-measures-admin (owner, 29 Nov 2026, AI upgrade piece E): the admin's view of how the chat is used. Every
// number here is made up.

const translate = createTranslator({ locale: "en", messages }) as unknown as Translate;
const words = messages.admin.aiAssistant.measures;

const MEASURES: ChatMeasures = {
  days: [
    { day: "2026-11-28", chats: 3, messages: 12, failed: 1, enquiries: 1, siteVisits: 0 },
    { day: "2026-11-29", chats: 5, messages: 28, failed: 1, enquiries: 2, siteVisits: 1 },
  ],
  chats: { count: 8, averageMessages: 5, averageMinutes: 6.5 },
  topics: [
    { topic: "project_search", messages: 14 },
    { topic: "knowledge", messages: 9 },
    { topic: "something_new", messages: 1 },
  ],
  noMatches: [
    {
      filters: {
        tool: "search_projects",
        locality: "Porur",
        bhk: 3,
        maxPrice: 8_000_000,
        status: "under_construction",
      },
      times: 4,
    },
    { filters: { tool: "search_properties", locality: "KK Nagar", listingType: "rent" }, times: 2 },
  ],
};

describe("ChatMeasuresSection: how the chat is used", () => {
  it("shows the headline numbers, the days newest first, the topics in words and the failed searches", () => {
    renderWithMessages(
      <ChatMeasuresSection measures={MEASURES} translate={translate} locale="en" />,
    );
    expect(screen.getByRole("heading", { name: words.title })).toBeVisible();
    expect(screen.getByText("6.5")).toBeVisible();
    expect(screen.getByText("5%")).toBeVisible();
    const table = screen.getByRole("table", { name: words.byDay });
    const rows = within(table).getAllByRole("row");
    expect(rows[1]).toHaveTextContent("29 Nov 2026");
    expect(screen.getByRole("list", { name: words.topics })).toHaveTextContent(
      words.topic.project_search,
    );
    expect(screen.getByText("something_new")).toBeVisible();
    expect(
      screen.getByText("Projects · Porur · under construction · 3 BHK · up to ₹80 L"),
    ).toBeVisible();
    expect(screen.getByText("Homes · KK Nagar · to rent")).toBeVisible();
  });

  it("says so when nobody used the chat and nothing failed", () => {
    renderWithMessages(
      <ChatMeasuresSection
        measures={{
          days: [],
          chats: { count: 0, averageMessages: 0, averageMinutes: 0 },
          topics: [],
          noMatches: [],
        }}
        translate={translate}
        locale="en"
      />,
    );
    expect(screen.getByText(words.empty)).toBeVisible();
    expect(screen.getByText(words.noTopics)).toBeVisible();
    expect(screen.getByText(words.noNoMatches)).toBeVisible();
    expect(screen.getByText("–")).toBeVisible();
  });
});
