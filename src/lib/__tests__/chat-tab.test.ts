// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { CHAT_CONFIRM_DRAFT_NAME, CHAT_TAB_PREFIX, forgetChatTab } from "../chat-tab";
import { resetDraftsForTests, saveDraft, takeDraft } from "../form-draft";

// AI-BUG-003: sign-out forgets everything the AI chat kept in the tab, and nothing else.

beforeEach(() => {
  window.sessionStorage.clear();
  resetDraftsForTests();
});

describe("forgetChatTab", () => {
  it("removes the conversation, the home page's question and a confirm card's message, and keeps the hints", () => {
    window.sessionStorage.setItem(`${CHAT_TAB_PREFIX}v1`, "{}");
    window.sessionStorage.setItem(`${CHAT_TAB_PREFIX}home-question:v1`, "{}");
    saveDraft(CHAT_CONFIRM_DRAFT_NAME, "/ai-search", { message: "my message" });
    saveDraft(CHAT_CONFIRM_DRAFT_NAME, "/resale-and-rent", { message: "another" });
    window.sessionStorage.setItem("findsprop.aiCta.clicked.hero", "1");
    saveDraft("enquiry", "/p/k3x9a2bd", { message: "an enquiry" });

    forgetChatTab();

    expect(Object.keys(window.sessionStorage).sort()).toEqual([
      "findsprop.aiCta.clicked.hero",
      "findsprop:draft:enquiry:/p/k3x9a2bd",
    ]);
    expect(takeDraft(CHAT_CONFIRM_DRAFT_NAME, "/ai-search")).toBeNull();
  });

  it("forgets a confirm message this page has already read", () => {
    saveDraft(CHAT_CONFIRM_DRAFT_NAME, "/ai-search", { message: "my message" });
    expect(takeDraft(CHAT_CONFIRM_DRAFT_NAME, "/ai-search")).toEqual({ message: "my message" });
    forgetChatTab();
    expect(takeDraft(CHAT_CONFIRM_DRAFT_NAME, "/ai-search")).toBeNull();
  });

  it("does nothing when the tab kept nothing", () => {
    expect(() => forgetChatTab()).not.toThrow();
    expect(window.sessionStorage.length).toBe(0);
  });
});
