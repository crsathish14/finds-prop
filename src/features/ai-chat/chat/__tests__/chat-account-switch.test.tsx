// @vitest-environment jsdom
import { act, cleanup, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import messages from "@/i18n/messages/en.json";
import { CHAT_CONFIRM_DRAFT_NAME, forgetChatTab } from "@/lib/chat-tab";
import { resetDraftsForTests, saveDraft } from "@/lib/form-draft";
import { renderWithMessages } from "../../../../../tests/render-intl";
import { STORAGE_KEY, type StoredChat } from "../chat-model";

// AI-BUG-003 (P1, privacy): signing out and signing in as another account in the same tab must never show the
// previous account's chat. The tab keeps the chat with an owner tag; the island drops what is not the viewer's, and
// sign-out (`forgetChatTab`, called by `useSignOut`) removes it. The tags here are made up.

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
const GUEST = "guest";
const ACCOUNT_A = "tagOfAccountA0000000aa";
const ACCOUNT_B = "tagOfAccountB0000000bb";
const QUESTION = "3 BHK near my office in Guindy";
const ANSWER = "I found two homes near Guindy.";

/** A conversation as the tab keeps it, for `owner` (left out: kept before the tag existed). */
function keep(owner: string | undefined, account = owner !== undefined && owner !== GUEST) {
  const chat: StoredChat = {
    version: 1,
    gate: false,
    account,
    ...(owner === undefined ? {} : { owner }),
    draft: "my private draft",
    entries: [
      { id: "a", role: "user", text: QUESTION, masked: false },
      {
        id: "b",
        role: "assistant",
        text: ANSWER,
        notes: [],
        references: [],
        replaced: false,
      },
    ],
  };
  window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(chat));
}

function stored(): StoredChat | null {
  const raw = window.sessionStorage.getItem(STORAGE_KEY);
  return raw === null ? null : (JSON.parse(raw) as StoredChat);
}

const box = () => screen.getByRole("textbox", { name: words.composer.label });

/** Opens the chat page as `owner`, as a fresh page load would, and waits for it to read the tab. */
async function open(owner: string) {
  cleanup();
  resetDraftsForTests();
  renderWithMessages(<ChatIsland owner={owner} controls={controls} />);
  // The tab is read in an effect after the first render; the composer is there either way.
  await screen.findByRole("textbox", { name: words.composer.label });
  await act(async () => undefined);
}

async function expectEmpty() {
  // An empty chat shows its example prompts.
  expect(await screen.findByText(words.examples.label)).toBeVisible();
  expect(screen.queryByText(QUESTION)).toBeNull();
  expect(screen.queryByText(ANSWER)).toBeNull();
  expect(box()).toHaveValue("");
}

function expectShown() {
  expect(screen.getByText(QUESTION)).toBeVisible();
  expect(screen.getByText(ANSWER)).toBeVisible();
  expect(box()).toHaveValue("my private draft");
}

beforeEach(() => {
  window.sessionStorage.clear();
  resetDraftsForTests();
  cards.read.mockReset();
  cards.read.mockResolvedValue({ ok: true, data: [] });
  vi.stubGlobal("fetch", vi.fn<typeof fetch>());
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("AI-BUG-003: a chat is shown only to the account it was kept for", () => {
  it("A signs out and B signs in on the same tab: B's chat starts empty", async () => {
    keep(ACCOUNT_A);
    await open(ACCOUNT_A);
    expectShown();
    forgetChatTab();
    expect(window.sessionStorage.getItem(STORAGE_KEY)).toBeNull();
    await open(ACCOUNT_B);
    await expectEmpty();
  });

  it("A signs out and signs in again: the chat starts empty", async () => {
    keep(ACCOUNT_A);
    await open(ACCOUNT_A);
    expectShown();
    forgetChatTab();
    await open(GUEST);
    await expectEmpty();
    await open(ACCOUNT_A);
    await expectEmpty();
  });

  it("A's session runs out and B signs in (no sign-out in this tab): empty for the guest and for B", async () => {
    keep(ACCOUNT_A);
    await open(GUEST);
    await expectEmpty();
    expect(stored()).toBeNull();
    await open(ACCOUNT_B);
    await expectEmpty();
  });

  it("the tab kept A's chat but B is now signed in (another tab signed in): empty, and A's chat is removed", async () => {
    keep(ACCOUNT_A);
    await open(ACCOUNT_B);
    await expectEmpty();
    expect(stored()).toBeNull();
    // Coming back as A does not bring it back either.
    await open(ACCOUNT_A);
    await expectEmpty();
  });

  it("a guest chats and then signs in: the chat is kept and becomes the account's", async () => {
    keep(GUEST);
    await open(GUEST);
    expectShown();
    await open(ACCOUNT_A);
    expectShown();
    expect(stored()?.owner).toBe(ACCOUNT_A);
    expect(stored()?.account).toBe(true);
    // From then on it is A's: another account does not see it.
    await open(ACCOUNT_B);
    await expectEmpty();
  });

  it("A reloads or opens another page: the chat is kept, still A's", async () => {
    keep(ACCOUNT_A);
    await open(ACCOUNT_A);
    expectShown();
    await open(ACCOUNT_A);
    expectShown();
    expect(stored()?.owner).toBe(ACCOUNT_A);
  });

  it("a value kept before the tag existed is a guest's for a guest, and dropped for an account", async () => {
    keep(undefined, false);
    await open(GUEST);
    expectShown();
    expect(stored()?.owner).toBe(GUEST);

    window.sessionStorage.clear();
    keep(undefined, false);
    await open(ACCOUNT_A);
    await expectEmpty();
    expect(stored()).toBeNull();

    // One kept while signed in, before the tag, is dropped for a guest too (as before).
    keep(undefined, true);
    await open(GUEST);
    await expectEmpty();
  });

  it("drops a confirm card's message kept for another account, and says nothing about it", async () => {
    keep(ACCOUNT_A);
    saveDraft(CHAT_CONFIRM_DRAFT_NAME, window.location.pathname, { message: "A's own message" });
    await open(ACCOUNT_B);
    await expectEmpty();
    expect(screen.queryByText("A's own message")).toBeNull();
    const kept = Object.keys(window.sessionStorage).filter((key) =>
      key.includes(CHAT_CONFIRM_DRAFT_NAME),
    );
    expect(kept).toEqual([]);
  });
});
