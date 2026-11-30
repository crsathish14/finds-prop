import { describe, expect, it, vi } from "vitest";
import type { AgentDone, ToolUse } from "../agent-types";

vi.mock("server-only", () => ({}));
const { chatInterestItems } = await import("../interest-points");

// UT-buyer-interest-chat-points (ADR-226): which points a chat message earns, read from the tools that ran only.

const HOME = { kind: "home", homeId: "k3m9p2xw", slug: "sea-view-flat" } as const;
const OTHER_HOME = { kind: "home", homeId: "p7q8r9s2", slug: "garden-villa" } as const;
const PROJECT = { kind: "project", slug: "kadal-vista" } as const;

function done(
  toolUses: ToolUse[],
  toolsRan: string[] = toolUses.map((use) => use.tool),
): AgentDone {
  return {
    type: "done",
    outcome: "answered",
    noticeKey: null,
    limit: null,
    fallbackReason: null,
    truncated: false,
    rounds: 2,
    retried: false,
    toolCallsPerRound: [toolUses.length],
    toolsRan,
    usage: { inputTokens: 0, outputTokens: 0, cachedInputTokens: 0, webSearches: 0 },
    references: [],
    toolResults: [],
    offers: [],
    toolUses,
  };
}

const use = (tool: string, cards: ToolUse["cards"] = []): ToolUse => ({ tool, cards, offer: null });

describe("UT-buyer-interest-chat-points: points from the tools that ran", () => {
  it("gives details to each home and project looked up", () => {
    expect(
      chatInterestItems(done([use("get_property", [HOME]), use("get_project", [PROJECT])])),
    ).toEqual([
      { kind: "home", key: "k3m9p2xw", action: "details", source: "chat" },
      { kind: "project", key: "kadal-vista", action: "details", source: "chat" },
    ]);
  });

  it("gives compare to each home compared, and nothing to a search", () => {
    expect(
      chatInterestItems(
        done([
          use("search_properties", [HOME, OTHER_HOME]),
          use("compare_properties", [HOME, OTHER_HOME]),
        ]),
      ),
    ).toEqual([
      { kind: "home", key: "k3m9p2xw", action: "compare", source: "chat" },
      { kind: "home", key: "p7q8r9s2", action: "compare", source: "chat" },
    ]);
  });

  it("gives EMI and builder to the one home looked up in that message", () => {
    expect(
      chatInterestItems(
        done([use("get_project", [PROJECT]), use("calculate_emi"), use("get_builder")]),
      ),
    ).toEqual([
      { kind: "project", key: "kadal-vista", action: "details", source: "chat" },
      { kind: "project", key: "kadal-vista", action: "emi", source: "chat" },
      { kind: "project", key: "kadal-vista", action: "builder", source: "chat" },
    ]);
  });

  it("gives EMI to nobody when no home or several were looked up", () => {
    expect(chatInterestItems(done([use("calculate_emi")]))).toEqual([]);
    expect(
      chatInterestItems(
        done([
          use("get_property", [HOME]),
          use("get_property", [OTHER_HOME]),
          use("calculate_emi"),
        ]),
      ).map((item) => item.action),
    ).toEqual(["details", "details"]);
  });

  it("gives visit days to the project a site visit was prepared for", () => {
    expect(
      chatInterestItems(
        done([
          {
            tool: "propose_site_visit",
            cards: [],
            offer: {
              state: "sign_in_required",
              kind: "site_visit",
              slug: "kadal-vista",
              visitDate: "2026-12-05",
              message: "x",
            },
          },
        ]),
      ),
    ).toEqual([{ kind: "project", key: "kadal-vista", action: "visit_days", source: "chat" }]);
  });

  it("counts a home once per action in a message", () => {
    expect(
      chatInterestItems(done([use("get_property", [HOME]), use("get_property", [HOME])])),
    ).toHaveLength(1);
  });
});

describe("UT-buyer-interest-chat-points: saving in words (ADR-228)", () => {
  it("gives saved to a home or project the chat saved, and nothing to a removal", () => {
    expect(
      chatInterestItems(
        done([
          use("save_listing", [PROJECT]),
          use("save_listing", []),
          use("save_listing", [HOME]),
        ]),
      ),
    ).toEqual([
      { kind: "project", key: "kadal-vista", action: "saved", source: "chat" },
      { kind: "home", key: "k3m9p2xw", action: "saved", source: "chat" },
    ]);
  });
});
