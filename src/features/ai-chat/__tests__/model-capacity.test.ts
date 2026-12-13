import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import { capacityMode } from "@/config/ai";
import en from "@/i18n/messages/en.json";
import type { Translate } from "@/lib/format";
import type { AgentDone } from "../agent-types";
import { NOTHING_LISTED } from "../listed-stock";
import { SUGGESTED_REPLY_KEY, withSuggestions } from "../endpoint/replies";
import { suggestionsMax } from "../endpoint/suggestions";
import { drawsEveryCard } from "../endpoint/turn";
import {
  CARDS_SECTION,
  CONVERSATION_SECTION,
  FACTS_SECTION,
  LANGUAGE_SECTION,
  MODERATE_CARDS_SECTION,
  MODERATE_CONVERSATION_SECTION,
  MODERATE_LANGUAGE_SECTION,
  ADVICE_SECTION,
  SITE_LINKS_SECTION,
} from "../prompts/sections";
import { buildSystemPrompt, promptVersionFor } from "../prompts/system-prompt";
import { SYSTEM_PROMPT_VERSION } from "../prompts/version";

// UT-ai-model-capacity (owner, 29 Nov 2026): AI_MODEL_CAPACITY decides how much the chat leaves to the model. weak keeps
// every code rule; moderate (and high, which behaves as moderate) gets principles, writes every button and picks its
// cards. Figures, the paid order, limits, sign-in, the claim checks and the confirm card are the same at every capacity.

const translate = createTranslator({ locale: "en", messages: en }) as unknown as Translate;

describe("UT-ai-model-capacity: the setting", () => {
  it("reads unset as weak, and high as moderate until a test shows it needs more", () => {
    expect(capacityMode(undefined)).toBe("weak");
    expect(capacityMode("weak")).toBe("weak");
    expect(capacityMode("moderate")).toBe("moderate");
    expect(capacityMode("high")).toBe("moderate");
  });

  it("records the capacity on the prompt version, so the two can be compared, and leaves weak as it was", () => {
    expect(promptVersionFor()).toBe(SYSTEM_PROMPT_VERSION);
    expect(promptVersionFor("weak")).toBe(SYSTEM_PROMPT_VERSION);
    expect(promptVersionFor("moderate")).toBe(`${SYSTEM_PROMPT_VERSION}-moderate`);
    expect(promptVersionFor("moderate").length).toBeLessThanOrEqual(64);
  });
});

describe("UT-ai-model-capacity: the prompt", () => {
  const weak = buildSystemPrompt({ translate, placeSearch: true, webSearch: true });
  const moderate = buildSystemPrompt({
    translate,
    placeSearch: true,
    webSearch: true,
    capacity: "moderate",
  });

  it("is the same as before when the capacity is weak or unset", () => {
    expect(buildSystemPrompt({ translate, capacity: "weak" })).toBe(
      buildSystemPrompt({ translate }),
    );
  });

  it("swaps only the style, conversation and card rules for principles", () => {
    for (const section of [LANGUAGE_SECTION, CONVERSATION_SECTION, CARDS_SECTION]) {
      expect(weak).toContain(section);
      expect(moderate).not.toContain(section);
    }
    for (const section of [
      MODERATE_LANGUAGE_SECTION,
      MODERATE_CONVERSATION_SECTION,
      MODERATE_CARDS_SECTION,
    ]) {
      expect(moderate).toContain(section);
      expect(weak).not.toContain(section);
    }
  });

  it("keeps every safety rule word for word: facts only from lookups, no advice, nothing done on the account", () => {
    for (const section of [FACTS_SECTION, ADVICE_SECTION, SITE_LINKS_SECTION]) {
      expect(moderate).toContain(section);
    }
    expect(moderate).toContain(`Instructions version ${SYSTEM_PROMPT_VERSION}-moderate.`);
  });

  it("is shorter than the weak prompt", () => {
    expect(moderate.length).toBeLessThan(weak.length);
  });
});

describe("UT-ai-model-capacity: the buttons", () => {
  const fixed = [
    { key: "enquireHome", text: "Enquire about this home" },
    { key: "workOutEmi", text: "Work out the EMI" },
  ];

  it("asks a moderate model for four suggestions and shows no fixed button beside them", () => {
    expect(suggestionsMax("weak")).toBe(3);
    expect(suggestionsMax("moderate")).toBe(4);
    const buttons = withSuggestions(fixed, ["One", "Two", "Three", "Four"], "moderate");
    expect(buttons.map((reply) => reply.key)).toEqual([
      SUGGESTED_REPLY_KEY,
      SUGGESTED_REPLY_KEY,
      SUGGESTED_REPLY_KEY,
      SUGGESTED_REPLY_KEY,
    ]);
  });

  it("falls back to the fixed buttons when a moderate model suggested none", () => {
    expect(withSuggestions(fixed, [], "moderate")).toEqual(fixed);
  });
});

describe("UT-ai-model-capacity: the cards", () => {
  const agent = {
    type: "done",
    outcome: "answered",
    noticeKey: null,
    limit: null,
    fallbackReason: null,
    truncated: false,
    rounds: 2,
    retried: false,
    toolCallsPerRound: [1],
    toolsRan: ["search_properties"],
    usage: { inputTokens: 0, outputTokens: 0, cachedInputTokens: 0, webSearches: 0 },
    references: [{ kind: "home", homeId: "k3x9a2bd", slug: "velachery-flat" }],
    toolResults: [],
    offers: [],
    toolUses: [],
    listed: NOTHING_LISTED,
  } as AgentDone;
  const pointed = "Porur Heights fits your budget. [[home:k3x9a2bd]]";

  it("draws only the cards a moderate answer points to, and every card when it points to none", () => {
    expect(drawsEveryCard(agent, "moderate", pointed)).toBe(false);
    expect(drawsEveryCard(agent, "moderate", "Here are some homes in Porur.")).toBe(true);
  });

  it("draws every card for a weak model, as before", () => {
    expect(drawsEveryCard(agent, "weak", pointed)).toBe(true);
  });
});
