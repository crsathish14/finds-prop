import { describe, expect, it, vi } from "vitest";
import { EMPTY_CHAT_STATE } from "../../state/chat-state";

vi.mock("server-only", () => ({}));
const { createTurnMemory } = await import("../../state/memory");
const { shownCheck } = await import("../turn");
const { shownKeys } = await import("../handler");

// UT-ai-shown (ADR-228): what counts as shown in this chat, which is all `save_listing` may act on.

describe("shownKeys: the homes and projects the page context names", () => {
  it("names the page's home or project, the compared homes and the last answer's cards", () => {
    expect(
      shownKeys({
        home: "k3m9p2xw",
        compare: ["p7q8r9s2"],
        shownHomes: ["a2b3c4d5"],
        project: "kadal-vista",
        shownProjects: ["vana-heights"],
      }),
    ).toEqual([
      "home:k3m9p2xw",
      "home:p7q8r9s2",
      "home:a2b3c4d5",
      "project:kadal-vista",
      "project:vana-heights",
    ]);
    expect(shownKeys(null)).toEqual([]);
  });
});

describe("shownCheck: the page context and what this chat remembers", () => {
  it("knows the named ones, the searches remembered and the offers made, and nothing else", () => {
    const memory = createTurnMemory({
      ...EMPTY_CHAT_STATE,
      seen: ["home:k3m9p2xw", "project:kadal-vista"],
      offered: ["project:vana-heights"],
    });
    const shown = shownCheck({ shown: ["home:a2b3c4d5"], memory });
    expect(shown("home:a2b3c4d5")).toBe(true);
    expect(shown("home:k3m9p2xw")).toBe(true);
    expect(shown("project:kadal-vista")).toBe(true);
    expect(shown("project:vana-heights")).toBe(true);
    expect(shown("home:zzzzzzzz")).toBe(false);
    expect(shown("project:nila-towers")).toBe(false);
  });

  it("without memory, only the named ones count", () => {
    const shown = shownCheck({ shown: ["project:kadal-vista"] });
    expect(shown("project:kadal-vista")).toBe(true);
    expect(shown("home:k3m9p2xw")).toBe(false);
  });
});
