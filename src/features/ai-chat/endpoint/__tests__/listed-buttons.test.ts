import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { textTurn, toolCallTurn } from "@/server/ai";
import type { AiChatTool } from "../../tools/types";
import type { ChatDeps } from "../types";
import { chatRequest, createHarness, readEvents, say } from "./harness";

const { handleAiChat } = await import("../handler");

// UT-ai-listed-buttons (ADR-175 amendment, 13 Dec 2026): what the turn's searches found listed reaches the reply-button
// call as its third text, and a button that names a place or a kind with nothing listed is dropped before it is shown.
// The homes and places are made up.

const searchInput = z.object({
  propertyTypes: z.array(z.string()).nullable(),
  locality: z.string().nullable(),
});
const searchOutput = z.record(z.string(), z.unknown());

/** A stand-in home search: plots in Nungambakkam find none; plots anywhere find one, in Tambaram. */
const searchTool: AiChatTool<z.infer<typeof searchInput>, z.infer<typeof searchOutput>> = {
  name: "search_properties",
  kind: "read",
  description: "Searches made-up homes, for the endpoint tests.",
  input: searchInput,
  output: searchOutput,
  async run(input) {
    const found = input.locality === null;
    return {
      output: {
        total: found ? 1 : 0,
        homes: found
          ? [
              {
                homeId: "t7p2lq9z",
                propertyType: "plot",
                untrustedText: { title: "Plot", locality: "Tambaram", city: "Chennai" },
              },
            ]
          : [],
        projects: [],
        widened: null,
        narrowBy: null,
      },
      references: found ? [{ kind: "home", homeId: "t7p2lq9z", slug: "plot-tambaram" }] : [],
    };
  },
};

const SEARCHES = toolCallTurn([
  {
    id: "call-1",
    name: "search_properties",
    input: { propertyTypes: ["plot"], locality: "Nungambakkam" },
  },
  { id: "call-2", name: "search_properties", input: { propertyTypes: ["plot"], locality: null } },
]);
const ANSWER = textTurn(
  "No plots are listed in Nungambakkam right now, and none in Adyar. One plot is listed in Tambaram.",
);

describe("UT-ai-listed-buttons: the reply buttons get what is listed", () => {
  it("passes the listed areas and kinds to the button call and drops a button for an area with none", async () => {
    const harness = createHarness({ script: [SEARCHES, ANSWER] });
    const suggestReplies = vi.fn<NonNullable<ChatDeps["suggestReplies"]>>(async () => ({
      texts: ["Plots in Adyar?", "Show me the Tambaram plot", "What should I check before buying?"],
      usage: null,
    }));
    const deps: ChatDeps = { ...harness.deps, tools: [searchTool], suggestReplies };
    const events = await readEvents(
      await handleAiChat(chatRequest(say("plots in Nungambakkam")), deps),
    );

    expect(suggestReplies).toHaveBeenCalledOnce();
    const [, asked] = suggestReplies.mock.calls[0] ?? [];
    expect(asked?.listed).toBe(
      [
        "Searched homes: plot in Nungambakkam: 0 matched.",
        "Searched homes: plot: 1 matched.",
        "Listed (kind, area: how many):",
        "- plot: 1",
        "- plot in Tambaram, Chennai: 1",
      ].join("\n"),
    );
    const replies = events.find((event) => event.type === "replies");
    const texts = replies?.type === "replies" ? replies.items.map((item) => item.text) : [];
    expect(texts).toContain("Show me the Tambaram plot");
    expect(texts).toContain("What should I check before buying?");
    expect(texts).not.toContain("Plots in Adyar?");
  });

  it("gives no listed text when the turn ran no search", async () => {
    const harness = createHarness({
      script: [textTurn("An EMI is the monthly payment on a home loan.")],
    });
    const suggestReplies = vi.fn<NonNullable<ChatDeps["suggestReplies"]>>(async () => ({
      texts: ["Plots in Adyar?"],
      usage: null,
    }));
    const deps: ChatDeps = { ...harness.deps, tools: [searchTool], suggestReplies };
    await readEvents(await handleAiChat(chatRequest(say("what is an EMI?")), deps));
    expect(suggestReplies.mock.calls[0]?.[1].listed).toBeNull();
  });
});
