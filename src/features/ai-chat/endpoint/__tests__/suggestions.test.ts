import { describe, expect, it } from "vitest";
import {
  createFakeAiProvider,
  failureTurn,
  HANGING_TURN,
  textTurn,
  toolCallTurn,
} from "@/server/ai/fake";
import { checkSuggestions, suggestReplies } from "../suggestions";

// UT-ai-suggested-replies (owner, 29 Nov 2026): reply buttons written by the AI in one small extra call, each checked by
// code before it is shown. The texts are made up.

const SOURCES = {
  sources: [
    "2 BHK in Porur under 70 lakh",
    "Here are 4 homes in Porur and Kadal Vista, from ₹62 L. Want 3 BHK too?",
  ],
  taken: ["Compare these homes"],
};

describe("UT-ai-suggested-replies: the checks", () => {
  it("keeps short follow-ups that use only what the customer or the answer named, at most three", () => {
    expect(
      checkSuggestions(
        [
          "Show 3 BHK too",
          "Any under ₹62 L?",
          "Tell me about Kadal Vista",
          "How does EMI work?",
          "Porur la vera edhavadhu irukka?",
        ],
        SOURCES,
      ),
    ).toEqual(["Show 3 BHK too", "Any under ₹62 L?", "Tell me about Kadal Vista"]);
  });

  it("drops a number or a name that is not in the customer's message or the answer", () => {
    expect(
      checkSuggestions(["Any under ₹45 L?", "What about Adyar?", "Show 5 BHK"], SOURCES),
    ).toEqual([]);
  });

  it("drops one that says something is done, holds a link or a contact, or makes a best or cheapest claim", () => {
    expect(
      checkSuggestions(
        [
          "Visit booked for Sunday",
          "Enquiry sent",
          "Open www.example.com",
          "Call +91 90000 12345",
          "Show the cheapest one",
          "Which is the best?",
        ],
        SOURCES,
      ),
    ).toEqual([]);
  });

  it("drops one that is too long, empty, or repeats a fixed button or an earlier suggestion", () => {
    expect(
      checkSuggestions(
        [
          "   ",
          "Show me every single 2 BHK home in Porur that has a big balcony and parking",
          "compare these homes",
          "Show 3 BHK too",
          "show 3 bhk  too",
        ],
        SOURCES,
      ),
    ).toEqual(["Show 3 BHK too"]);
  });

  it("allows a site visit or an enquiry: a click only sends the words, the confirm card still asks", () => {
    expect(checkSuggestions(["Book a site visit", "Enquire about Kadal Vista"], SOURCES)).toEqual([
      "Book a site visit",
      "Enquire about Kadal Vista",
    ]);
  });
});

describe("UT-ai-suggested-replies: the extra call", () => {
  const ask = (provider: ReturnType<typeof createFakeAiProvider>) =>
    suggestReplies({
      provider,
      customerMessage: "2 BHK in Porur",
      answer: "Here are 4 homes in Porur.",
      signal: new AbortController().signal,
    });

  it("makes the model call the one tool, with the message and the answer only, and counts its tokens", async () => {
    const provider = createFakeAiProvider([
      toolCallTurn(
        [{ id: "c1", name: "suggest_replies", input: { suggestions: ["Show 3 BHK too"] } }],
        { usage: { inputTokens: 300, outputTokens: 20 } },
      ),
    ]);
    const result = await ask(provider);
    expect(result.texts).toEqual(["Show 3 BHK too"]);
    expect(result.usage).toMatchObject({ inputTokens: 300, outputTokens: 20 });
    const [call] = provider.calls;
    expect(call?.toolChoice).toBe("required");
    // A light call: little reasoning, so it is quick and the output budget goes to the buttons.
    expect(call?.reasoning).toBe("light");
    expect(call?.tools.map((tool) => tool.name)).toEqual(["suggest_replies"]);
    expect(call?.messages).toHaveLength(1);
  });

  it("gives none, never an error, when the model fails, answers in text, or gives the wrong shape", async () => {
    for (const turn of [
      failureTurn("unavailable"),
      textTurn("Show 3 BHK too"),
      toolCallTurn([{ id: "c1", name: "suggest_replies", input: { suggestions: "Show 3 BHK" } }]),
    ]) {
      const result = await ask(createFakeAiProvider([turn]));
      expect(result.texts).toEqual([]);
    }
  });

  it("gives none when the call runs past the customer leaving", async () => {
    const left = new AbortController();
    const pending = suggestReplies({
      provider: createFakeAiProvider([HANGING_TURN]),
      customerMessage: "2 BHK in Porur",
      answer: "Here are 4 homes in Porur.",
      signal: left.signal,
    });
    left.abort();
    expect((await pending).texts).toEqual([]);
  });
});
