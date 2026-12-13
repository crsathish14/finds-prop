import { describe, expect, it, vi } from "vitest";
import type { AgentDone, ToolUse } from "../agent-types";
import { NOTHING_LISTED } from "../listed-stock";

vi.mock("server-only", () => ({}));
const { aboutAfter, chatInterestItems } = await import("../interest-points");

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
    listed: NOTHING_LISTED,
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

// AI-BUG-002: the customer usually asks about a home in one message and for its EMI or builder in a later one, where
// the model runs only `calculate_emi` or `get_builder`. The chat state keeps the one home or project the chat was about
// (`aboutAfter`), and the later message credits it.
describe("UT-buyer-interest-chat-points: EMI and builder in a later message", () => {
  /** Runs the messages one after another as the chat state does, and returns the points of the last one. */
  function lastMessagePoints(messages: AgentDone[]) {
    let about: string | null = null;
    let points: ReturnType<typeof chatInterestItems> = [];
    for (const message of messages) {
      points = chatInterestItems(message, about);
      about = aboutAfter(message, about);
    }
    return points;
  }

  it("gives EMI to the home looked up in an earlier message", () => {
    expect(
      lastMessagePoints([done([use("get_property", [HOME])]), done([use("calculate_emi")])]),
    ).toEqual([{ kind: "home", key: "k3m9p2xw", action: "emi", source: "chat" }]);
  });

  it("gives builder to the project looked up in an earlier message, and keeps it for the EMI after", () => {
    const BUILDER_PROJECT = { kind: "project", slug: "kadal-heights" } as const;
    const lookup = done([use("get_project", [PROJECT])]);
    const builder = done([use("get_builder", [BUILDER_PROJECT, PROJECT])]);
    expect(lastMessagePoints([lookup, builder])).toEqual([
      { kind: "project", key: "kadal-vista", action: "builder", source: "chat" },
    ]);
    expect(lastMessagePoints([lookup, builder, done([use("calculate_emi")])])).toEqual([
      { kind: "project", key: "kadal-vista", action: "emi", source: "chat" },
    ]);
  });

  it("gives EMI to nobody after a message that looked up two homes", () => {
    const two = done([use("get_property", [HOME]), use("get_property", [OTHER_HOME])]);
    expect(lastMessagePoints([two, done([use("calculate_emi")])])).toEqual([]);
    // One home first, then two: the chat is no longer about the first one.
    expect(
      lastMessagePoints([done([use("get_property", [HOME])]), two, done([use("calculate_emi")])]),
    ).toEqual([]);
  });

  it("gives EMI to nobody when no home was looked up before", () => {
    expect(lastMessagePoints([done([use("calculate_emi")])])).toEqual([]);
    expect(lastMessagePoints([done([use("calculate_emi")]), done([use("calculate_emi")])])).toEqual(
      [],
    );
  });

  it("gives EMI to nobody after a search or a comparison put several homes in view", () => {
    const looked = done([use("get_property", [HOME])]);
    const emi = done([use("calculate_emi")]);
    expect(
      lastMessagePoints([looked, done([use("search_properties", [HOME, OTHER_HOME])]), emi]),
    ).toEqual([]);
    expect(
      lastMessagePoints([looked, done([use("compare_properties", [HOME, OTHER_HOME])]), emi]),
    ).toEqual([]);
  });

  it("keeps the home through messages that looked nothing up", () => {
    expect(
      lastMessagePoints([
        done([use("get_property", [HOME])]),
        done([use("area_rates")]),
        done([use("calculate_emi")]),
      ]),
    ).toEqual([{ kind: "home", key: "k3m9p2xw", action: "emi", source: "chat" }]);
  });

  it("keeps today's rule when the message itself looked up one or several", () => {
    // One looked up in this message: that one, not the one remembered.
    expect(
      chatInterestItems(
        done([use("get_property", [OTHER_HOME]), use("calculate_emi")]),
        "home:k3m9p2xw",
      ),
    ).toEqual([
      { kind: "home", key: "p7q8r9s2", action: "details", source: "chat" },
      { kind: "home", key: "p7q8r9s2", action: "emi", source: "chat" },
    ]);
    // Several looked up in this message: none, even with one remembered.
    expect(
      chatInterestItems(
        done([
          use("get_property", [HOME]),
          use("get_property", [OTHER_HOME]),
          use("calculate_emi"),
        ]),
        "project:kadal-vista",
      ).map((item) => item.action),
    ).toEqual(["details", "details"]);
  });

  it("credits nobody for a remembered text that is not a record key", () => {
    expect(chatInterestItems(done([use("calculate_emi")]), "kadal-vista")).toEqual([]);
    expect(chatInterestItems(done([use("calculate_emi")]), "agent:x1")).toEqual([]);
  });

  it("remembers the one home or project from the tools that ran only", () => {
    expect(aboutAfter(done([use("get_project", [PROJECT])]), null)).toBe("project:kadal-vista");
    expect(aboutAfter(done([use("calculate_emi")]), "home:k3m9p2xw")).toBe("home:k3m9p2xw");
    expect(aboutAfter(done([]), "home:k3m9p2xw")).toBe("home:k3m9p2xw");
    expect(aboutAfter(done([use("search_projects", [PROJECT])]), "home:k3m9p2xw")).toBeNull();
    // A search that found nothing put nothing in view.
    expect(aboutAfter(done([use("search_properties", [])]), "home:k3m9p2xw")).toBe("home:k3m9p2xw");
  });
});
