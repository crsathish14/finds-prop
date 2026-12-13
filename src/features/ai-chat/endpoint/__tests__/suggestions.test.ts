import { describe, expect, it } from "vitest";
import {
  createFakeAiProvider,
  failureTurn,
  HANGING_TURN,
  textTurn,
  toolCallTurn,
} from "@/server/ai/fake";
import { CITY_ZONES } from "@/config/zones";
import { createListedStock } from "../../listed-stock";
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

describe("UT-ai-suggested-replies: only what is listed (ADR-175 amendment, 13 Dec 2026)", () => {
  // Plots in Nungambakkam found none; a second search found one plot, in Tambaram.
  const listed = createListedStock("Chennai");
  listed.add(
    "search_properties",
    { propertyTypes: ["plot"], locality: "Nungambakkam", city: null },
    { total: 0, homes: [], projects: [], widened: null, narrowBy: null },
  );
  listed.add(
    "search_properties",
    { propertyTypes: ["plot"], locality: null, city: null },
    {
      total: 1,
      homes: [{ propertyType: "plot", untrustedText: { locality: "Tambaram", city: "Chennai" } }],
      projects: [],
      widened: null,
      narrowBy: null,
    },
  );
  const check = (texts: readonly string[]) =>
    checkSuggestions(texts, {
      sources: [
        "plots in Nungambakkam",
        "No plots are listed in Nungambakkam right now, or in Adyar. One plot is listed in Tambaram.",
      ],
      taken: [],
      listed: listed.stock(),
      zones: CITY_ZONES,
    });

  it("drops a button that names a place or a kind with nothing listed, even when the answer names it", () => {
    expect(
      check([
        "Plots in Adyar?",
        "plots in velachery",
        "Show plots in Nungambakkam under ___",
        "Flats in Tambaram",
        "Any villas?",
      ]),
    ).toEqual([]);
  });

  it("keeps a listed place and kind, and a button that names neither", () => {
    expect(
      check([
        "Tell me about the Tambaram plot",
        "What should I ask the seller?",
        "Plots in Adyar?",
      ]),
    ).toEqual(["Tell me about the Tambaram plot", "What should I ask the seller?"]);
  });

  it("lets a button name a listed area the answer did not", () => {
    expect(
      checkSuggestions(["Plots in Tambaram under ___"], {
        sources: ["plots in Nungambakkam", "No plots are listed in Nungambakkam right now."],
        taken: [],
        listed: listed.stock(),
        zones: CITY_ZONES,
      }),
    ).toEqual(["Plots in Tambaram under ___"]);
  });

  it("checks as before when no search ran", () => {
    expect(checkSuggestions(["Plots in Porur?"], SOURCES)).toEqual(["Plots in Porur?"]);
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
    expect(call?.timingLabel).toBe("suggestions");
    expect(call?.tools.map((tool) => tool.name)).toEqual(["suggest_replies"]);
    expect(call?.messages).toHaveLength(1);
  });

  it("gives the call what is listed as a third text, and tells it to name only areas and kinds from it", async () => {
    const provider = createFakeAiProvider([
      toolCallTurn([{ id: "c1", name: "suggest_replies", input: { suggestions: [] } }]),
    ]);
    await suggestReplies({
      provider,
      customerMessage: "plots in Nungambakkam",
      answer: "No plots are listed in Nungambakkam right now.",
      listed: "Searched homes: plot in Nungambakkam, Chennai: 0 matched.\nListed: nothing.",
      signal: new AbortController().signal,
    });
    const [call] = provider.calls;
    const [message] = call?.messages ?? [];
    expect(message?.role === "user" ? message.text : "").toContain(
      "What is listed:\nSearched homes: plot in Nungambakkam, Chennai: 0 matched.",
    );
    expect(call?.system).toContain("takes it only from What is listed");
    expect(call?.system).toContain("___");
    expect(call?.system).toContain("Never call anything the best, cheapest or largest");
  });

  it("sends no What is listed when no search ran", async () => {
    const provider = createFakeAiProvider([
      toolCallTurn([{ id: "c1", name: "suggest_replies", input: { suggestions: [] } }]),
    ]);
    await ask(provider);
    const [message] = provider.calls[0]?.messages ?? [];
    expect(message?.role === "user" ? message.text : "").not.toContain("What is listed");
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
