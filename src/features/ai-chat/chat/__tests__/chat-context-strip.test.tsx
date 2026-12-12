// @vitest-environment jsdom
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ChatContextItem } from "@/components/domain/chat-context-strip";
import messages from "@/i18n/messages/en.json";
import { CHAT_CONFIRM_DRAFT_NAME } from "@/lib/chat-tab";
import { resetDraftsForTests, saveDraft } from "@/lib/form-draft";
import { renderWithMessages } from "../../../../../tests/render-intl";
import { encodeChatEvent, type ChatStreamEvent } from "../../endpoint/events";
import { STORAGE_KEY, type StoredChat } from "../chat-model";
import { HOME_QUESTION_KEY } from "../home-question";

const cards = vi.hoisted(() => ({ read: vi.fn(), confirm: vi.fn() }));
vi.mock("../../actions", () => ({
  readChatCardsAction: cards.read,
  confirmChatProposal: cards.confirm,
}));

const { ChatIsland } = await import("../chat.client");

const controls = {
  Save: ({ shortId }: { shortId: string }) => <button type="button">Save {shortId}</button>,
  SaveProject: ({ slug }: { slug: string }) => <button type="button">Save project {slug}</button>,
  Compare: ({ shortId }: { shortId: string }) => <span>Compare {shortId}</span>,
};

const words = messages.ai;
const prefill = words.context.prefill;

const SALE: ChatContextItem = {
  kind: "home",
  home: {
    href: "/resale-and-rent/two-bhk-k3x9a2bd",
    title: "Two bedroom flat in Velachery",
    locality: "Velachery",
    city: "Chennai",
    rupees: 85_00_000,
    listingType: "sale",
  },
};
const RENT: ChatContextItem = {
  kind: "home",
  home: { ...SALE.home, listingType: "rent", rupees: 25_000, title: "Flat to rent in Adyar" },
};
const PROJECT: ChatContextItem = {
  kind: "project",
  project: { href: "/projects/kadal-vista", name: "Kadal Vista", developerName: "Kadal Homes" },
};
const COMPARE: ChatContextItem = {
  kind: "compare",
  compare: {
    href: "/compare?ids=k3x9a2bd,m4y8b3ce",
    homes: [{ title: "Two bedroom flat" }, { title: "Three bedroom villa" }],
  },
};

function stream(events: ChatStreamEvent[]): Response {
  return new Response(
    new ReadableStream({
      start(controller) {
        for (const event of events) controller.enqueue(encodeChatEvent(event));
        controller.close();
      },
    }),
    { headers: { "content-type": "application/x-ndjson" } },
  );
}

const answered = (text: string, more: ChatStreamEvent[] = []): Response =>
  stream([
    { type: "start", requestId: "r" },
    ...more,
    { type: "text", text },
    { type: "done", outcome: "answered" },
  ]);

const fetchMock = vi.fn<typeof fetch>();

function sentBody(call: number): Record<string, unknown> {
  return JSON.parse(String(fetchMock.mock.calls[call]?.[1]?.body)) as Record<string, unknown>;
}

const box = () => screen.getByRole("textbox", { name: words.composer.label });
const sendButton = () => screen.getByRole("button", { name: words.composer.send });
const strip = () => screen.queryByRole("group", { name: words.context.label });
const shownStrip = () => screen.getByRole("group", { name: words.context.label });

async function ready() {
  await screen.findByText(words.examples.label);
}

function keepChat(chat: Partial<StoredChat>) {
  const whole: StoredChat = {
    version: 1,
    gate: false,
    account: false,
    draft: "",
    entries: [],
    ...chat,
  };
  window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(whole));
}

beforeEach(() => {
  window.sessionStorage.clear();
  resetDraftsForTests();
  window.history.replaceState(null, "", "/ai-search?home=k3x9a2bd");
  fetchMock.mockReset();
  cards.read.mockReset();
  cards.read.mockResolvedValue({ ok: true, data: [] });
  cards.confirm.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("the 'Asking about' strip and its pre-typed question (ASK_ABOUT plan, PR 2)", () => {
  it.each([
    ["a home for sale", SALE, { home: "k3x9a2bd" }, prefill.sale],
    ["a home for rent", RENT, { home: "k3x9a2bd" }, prefill.rent],
    ["a project", PROJECT, { project: "kadal-vista" }, prefill.project],
    ["compared homes", COMPARE, { compare: ["k3x9a2bd", "m4y8b3ce"] }, prefill.compare],
  ])(
    "for %s draws the strip above the box and types its question, sending nothing",
    async (_name, item, context, text) => {
      renderWithMessages(
        <ChatIsland owner="account-a" controls={controls} context={context} strip={item} />,
      );
      await ready();
      await waitFor(() => expect(box()).toHaveValue(text));
      // Inside the box's dock, just above the box.
      const shown = shownStrip();
      const composer = document.querySelector('[data-slot="chat-composer"]');
      if (composer === null) throw new Error("The box is missing");
      expect(
        shown.compareDocumentPosition(composer) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it("names the home in the strip and links back to its page", async () => {
    renderWithMessages(
      <ChatIsland owner="guest" controls={controls} context={{ home: "k3x9a2bd" }} strip={SALE} />,
    );
    await ready();
    const link = within(shownStrip()).getByRole("link", { name: "Two bedroom flat in Velachery" });
    expect(link).toHaveAttribute("href", "/resale-and-rent/two-bhk-k3x9a2bd");
  });

  it("sends the pre-typed question only when Send is pressed, with the home as context, and keeps the strip", async () => {
    fetchMock.mockResolvedValueOnce(answered("It is fairly priced for Velachery."));
    const user = userEvent.setup();
    renderWithMessages(
      <ChatIsland owner="guest" controls={controls} context={{ home: "k3x9a2bd" }} strip={SALE} />,
    );
    await ready();
    await waitFor(() => expect(box()).toHaveValue(prefill.sale));
    await user.click(sendButton());
    await screen.findByText("It is fairly priced for Velachery.");
    expect(sentBody(0)["messages"]).toEqual([{ role: "user", text: prefill.sale }]);
    expect(sentBody(0)["context"]).toEqual({ home: "k3x9a2bd" });
    expect(strip()).not.toBeNull();
    expect(box()).toHaveValue("");
  });

  it("draws no strip and types nothing when the context gave nothing (a bad or stale link, or a guest's project)", async () => {
    renderWithMessages(
      <ChatIsland owner="guest" controls={controls} context={null} strip={null} />,
    );
    await ready();
    expect(strip()).toBeNull();
    expect(box()).toHaveValue("");
  });

  it("keeps the draft the tab kept instead of the question", async () => {
    keepChat({ draft: "Is there parking?" });
    renderWithMessages(
      <ChatIsland owner="guest" controls={controls} context={{ home: "k3x9a2bd" }} strip={SALE} />,
    );
    await ready();
    await waitFor(() => expect(box()).toHaveValue("Is there parking?"));
    expect(strip()).not.toBeNull();
  });

  it("lets a confirm card's message brought back win over the question", async () => {
    const kept = "Is this home still available? I would like to visit this Saturday.";
    saveDraft(CHAT_CONFIRM_DRAFT_NAME, window.location.pathname, { message: kept });
    renderWithMessages(
      <ChatIsland
        owner="account-a"
        controls={controls}
        context={{ home: "k3x9a2bd" }}
        strip={SALE}
      />,
    );
    await ready();
    await waitFor(() => expect(box()).toHaveValue(kept));
  });

  it("sends the home page's question and types nothing after it", async () => {
    fetchMock.mockResolvedValueOnce(answered("Two homes in Velachery."));
    window.sessionStorage.setItem(
      HOME_QUESTION_KEY,
      JSON.stringify({ text: "2 BHK in Velachery" }),
    );
    renderWithMessages(
      <ChatIsland owner="guest" controls={controls} context={{ home: "k3x9a2bd" }} strip={SALE} />,
    );
    await screen.findByText("Two homes in Velachery.");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(box()).toHaveValue("");
  });

  it("shows neither the strip nor the question behind the sign-in gate", async () => {
    keepChat({ gate: true });
    renderWithMessages(
      <ChatIsland owner="guest" controls={controls} context={{ home: "k3x9a2bd" }} strip={SALE} />,
    );
    const gate = await screen.findByRole("region", { name: words.signInGateTitle });
    expect(gate).toBeVisible();
    expect(strip()).toBeNull();
    await waitFor(() =>
      expect(window.sessionStorage.getItem(STORAGE_KEY)).toContain('"gate":true'),
    );
    expect(JSON.parse(window.sessionStorage.getItem(STORAGE_KEY) ?? "{}").draft).toBe("");
  });
});

describe("✕ on the strip (ASK_ABOUT plan, PR 2)", () => {
  it("drops the context, takes it off the address without a new history entry, clears the untouched question and moves focus to the box", async () => {
    window.history.replaceState(null, "", "/ai-search?home=k3x9a2bd&utm_source=share");
    const entries = window.history.length;
    const user = userEvent.setup();
    renderWithMessages(
      <ChatIsland owner="guest" controls={controls} context={{ home: "k3x9a2bd" }} strip={SALE} />,
    );
    await ready();
    await waitFor(() => expect(box()).toHaveValue(prefill.sale));
    await user.click(screen.getByRole("button", { name: words.context.remove.home }));
    expect(strip()).toBeNull();
    expect(box()).toHaveValue("");
    expect(box()).toHaveFocus();
    expect(window.location.pathname).toBe("/ai-search");
    expect(window.location.search).toBe("?utm_source=share");
    expect(window.history.length).toBe(entries);

    fetchMock.mockResolvedValueOnce(answered("Sure."));
    await user.type(box(), "Homes in Adyar");
    await user.click(sendButton());
    await screen.findByText("Sure.");
    expect(sentBody(0)).not.toHaveProperty("context");
  });

  it("keeps what the visitor wrote in the box", async () => {
    const user = userEvent.setup();
    renderWithMessages(
      <ChatIsland
        owner="account-a"
        controls={controls}
        context={{ project: "kadal-vista" }}
        strip={PROJECT}
      />,
    );
    await ready();
    await waitFor(() => expect(box()).toHaveValue(prefill.project));
    await user.type(box(), " And schools?");
    await user.click(screen.getByRole("button", { name: words.context.remove.project }));
    expect(strip()).toBeNull();
    expect(box()).toHaveValue(`${prefill.project} And schools?`);
  });

  it("still sends the homes the last answer showed", async () => {
    fetchMock
      .mockResolvedValueOnce(
        answered("Here is one like it.", [
          { type: "card", reference: { kind: "home", homeId: "m4y8b3ce", slug: "two" } },
        ]),
      )
      .mockResolvedValueOnce(answered("It has a park nearby."));
    const user = userEvent.setup();
    renderWithMessages(
      <ChatIsland owner="guest" controls={controls} context={{ home: "k3x9a2bd" }} strip={SALE} />,
    );
    await ready();
    await waitFor(() => expect(box()).toHaveValue(prefill.sale));
    await user.click(sendButton());
    await screen.findByText("Here is one like it.");
    expect(sentBody(0)["context"]).toEqual({ home: "k3x9a2bd" });

    await user.click(screen.getByRole("button", { name: words.context.remove.home }));
    await waitFor(() => expect(box()).toBeEnabled());
    await user.type(box(), "what is near it?");
    await user.click(sendButton());
    await screen.findByText("It has a park nearby.");
    expect(sentBody(1)["context"]).toEqual({ shownHomes: ["m4y8b3ce"] });
  });
});
