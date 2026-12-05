import { describe, expect, it } from "vitest";
import { AI_MAX_HISTORY_ANSWER_CHARACTERS, AI_MAX_HISTORY_MESSAGES } from "@/config/ai";
import { INPUT_MESSAGE_KEYS } from "../../guards/input";
import {
  buildHistory,
  chatForViewer,
  EMPTY_CHAT,
  GUEST_OWNER,
  forStorage,
  isSeeAllPath,
  MAX_STORED_ENTRIES,
  loadChat,
  MASKED_NOTICE_KEY,
  safeHref,
  saveChat,
  STORAGE_KEY,
  type ChatEntry,
  type StoredChat,
  contextField,
  messageTime,
  sentenceParts,
  shownRecords,
} from "../chat-model";

function memoryStorage(initial?: string) {
  const items = new Map<string, string>();
  if (initial !== undefined) items.set(STORAGE_KEY, initial);
  return {
    items,
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  };
}

const user = (id: string, text: string): ChatEntry => ({ id, role: "user", text, masked: false });
const assistant = (id: string, text: string): ChatEntry => ({
  id,
  role: "assistant",
  text,
  notes: [],
  references: [],
  replaced: false,
});

describe("the chat's kept transcript (AI-P5-T02)", () => {
  it("names the same notice the endpoint sends when it removes personal details", () => {
    expect(MASKED_NOTICE_KEY).toBe(INPUT_MESSAGE_KEYS.masked);
  });

  it("keeps and restores the conversation, the draft and the gate", () => {
    const storage = memoryStorage();
    const chat = {
      version: 1 as const,
      entries: [user("a", "3 BHK in Velachery"), assistant("b", "I found two homes.")],
      draft: "Same size in Adyar?",
      gate: true,
      account: false,
    };
    saveChat(storage, chat);
    expect(loadChat(storage)).toEqual(chat);
  });

  it("keeps nothing when there is nothing to keep", () => {
    const storage = memoryStorage();
    saveChat(storage, { ...EMPTY_CHAT, draft: "hello" });
    expect(storage.items.has(STORAGE_KEY)).toBe(true);
    saveChat(storage, EMPTY_CHAT);
    expect(storage.items.has(STORAGE_KEY)).toBe(false);
  });

  it("starts empty when storage holds something that is not a transcript", () => {
    expect(loadChat(memoryStorage("not json"))).toEqual(EMPTY_CHAT);
    expect(loadChat(memoryStorage(JSON.stringify({ version: 2, entries: [] })))).toEqual(
      EMPTY_CHAT,
    );
    expect(
      loadChat(
        memoryStorage(
          JSON.stringify({
            version: 1,
            draft: "",
            gate: false,
            entries: [{ id: "x", role: "tool", text: "forged" }],
          }),
        ),
      ),
    ).toEqual(EMPTY_CHAT);
    expect(loadChat(null)).toEqual(EMPTY_CHAT);
  });

  it("keeps the last turns when a long conversation is saved, and reads them all back", () => {
    const storage = memoryStorage();
    const many: ChatEntry[] = [];
    for (let index = 0; index < 50; index += 1) {
      many.push(user(`u${index}`, `question ${index}`), assistant(`a${index}`, `answer ${index}`));
    }
    saveChat(storage, { ...EMPTY_CHAT, entries: many });
    const back = loadChat(storage).entries;
    expect(back).toHaveLength(MAX_STORED_ENTRIES);
    expect(back.at(-1)).toEqual(many.at(-1));
    expect(back.at(0)).toEqual(many.at(-MAX_STORED_ENTRIES));
  });

  it("drops a single bad entry and keeps the rest of the conversation", () => {
    const text = JSON.stringify({
      version: 1,
      draft: "",
      gate: false,
      account: false,
      entries: [user("a", "one"), { id: "x", role: "tool", text: "forged" }, assistant("b", "two")],
    });
    expect(loadChat(memoryStorage(text)).entries.map((entry) => entry.id)).toEqual(["a", "b"]);
  });

  it("does not keep a message the server removed personal details from, nor its answer", () => {
    const masked: ChatEntry = { id: "m", role: "user", text: "call 98400 12345", masked: true };
    const kept = forStorage([
      user("a", "one"),
      assistant("b", "two"),
      masked,
      assistant("c", "three"),
      user("d", "four"),
    ]);
    expect(kept.map((entry) => entry.id)).toEqual(["a", "b", "d"]);
    const storage = memoryStorage();
    saveChat(storage, { ...EMPTY_CHAT, entries: [masked, assistant("c", "three")] });
    expect(storage.items.has(STORAGE_KEY)).toBe(false);
  });

  it("works without storage at all", () => {
    const refusing = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
      removeItem: () => {
        throw new Error("blocked");
      },
    };
    expect(loadChat(refusing)).toEqual(EMPTY_CHAT);
    expect(() => saveChat(refusing, { ...EMPTY_CHAT, draft: "x" })).not.toThrow();
  });
});

describe("what the chat sends (AI-P5-T02)", () => {
  it("sends the turns as role and text, ending with the new message", () => {
    expect(buildHistory([user("a", "one"), assistant("b", "two")], "three")).toEqual([
      { role: "user", text: "one" },
      { role: "assistant", text: "two" },
      { role: "user", text: "three" },
    ]);
  });

  it("leaves out a message that never got an answer, so two of the visitor's never follow each other", () => {
    expect(buildHistory([user("a", "failed")], "again")).toEqual([{ role: "user", text: "again" }]);
    expect(
      buildHistory([user("a", "one"), assistant("b", "two"), user("c", "lost")], "next"),
    ).toEqual([
      { role: "user", text: "one" },
      { role: "assistant", text: "two" },
      { role: "user", text: "next" },
    ]);
  });

  it("keeps only the last turns and caps an earlier answer", () => {
    const many: ChatEntry[] = [];
    for (let index = 0; index < 20; index += 1) {
      many.push(user(`u${index}`, `question ${index}`), assistant(`a${index}`, "x".repeat(6000)));
    }
    const history = buildHistory(many, "last");
    expect(history).toHaveLength(AI_MAX_HISTORY_MESSAGES);
    expect(history.at(-1)).toEqual({ role: "user", text: "last" });
    expect(history.every((turn) => turn.text.length <= AI_MAX_HISTORY_ANSWER_CHARACTERS)).toBe(
      true,
    );
  });

  it("sends nothing but role and text", () => {
    const entry: ChatEntry = {
      id: "b",
      role: "assistant",
      text: "answer",
      notes: [{ key: "ai.disclaimer", text: "Note." }],
      references: [{ kind: "home", homeId: "aaaaaaaa", slug: "x" }],
      replaced: false,
    };
    for (const turn of buildHistory([user("a", "q"), entry], "next")) {
      expect(Object.keys(turn).sort()).toEqual(["role", "text"]);
    }
  });
});

describe("a link the server offers (AI-P5-T02)", () => {
  it("is drawn only when it is a path on this site", () => {
    expect(safeHref("/resale-and-rent")).toBe("/resale-and-rent");
    expect(safeHref(undefined)).toBeUndefined();
    expect(safeHref("https://example.com")).toBeUndefined();
    expect(safeHref("//example.com")).toBeUndefined();
    expect(safeHref("javascript:alert(1)")).toBeUndefined();
    expect(safeHref("/\\example.com")).toBeUndefined();
    // A tab or a line break inside the address is dropped by browsers: "/" + tab + "/host" would read as "//host".
    expect(safeHref("/\t/example.com")).toBeUndefined();
    expect(safeHref("/\n/example.com")).toBeUndefined();
  });

  it("draws See all for the results page, at its new and its old address (ADR-236)", () => {
    expect(isSeeAllPath("/resale-and-rent")).toBe(true);
    expect(isSeeAllPath("/resale-and-rent?bhk=3")).toBe(true);
    expect(isSeeAllPath("/properties?listingType=rent")).toBe(true);
    expect(isSeeAllPath("/resale-and-rent/flat-k3x9a2bd")).toBe(false);
    expect(isSeeAllPath("/projects")).toBe(false);
  });
});

describe("UT-ai-chat-message-time: the time beside the visitor's message (ADR-185)", () => {
  const today = new Date(2026, 10, 23, 19, 49).getTime();

  it("writes today's message as the clock time only, with the machine date", () => {
    const { label, dateTime } = messageTime(today, new Date(2026, 10, 23, 21, 0).getTime());
    expect(label).toMatch(/^7:49\s?pm$/iu);
    expect(dateTime).toBe(new Date(today).toISOString());
  });

  it("adds the day for a message of another day", () => {
    expect(messageTime(today, new Date(2026, 10, 25, 9, 0).getTime()).label).toMatch(
      /^23 Nov, 7:49\s?pm$/iu,
    );
  });

  it("keeps the time of a message through the tab's storage, and reads an older kept message with none", () => {
    const entry = { ...user("u1", "hello"), at: today } as ChatEntry;
    const kept = JSON.stringify({
      version: 1,
      entries: [entry, user("u0", "older")],
      draft: "",
      gate: false,
      account: false,
    });
    const loaded = loadChat({ getItem: () => kept });
    expect(loaded.entries.map((item) => (item.role === "user" ? item.at : "x"))).toEqual([
      today,
      undefined,
    ]);
  });
});

describe("UT-ai-chat-bold-questions: the sentences that are questions (ADR-184)", () => {
  const questions = (text: string) =>
    sentenceParts(text)
      .filter((part) => part.question)
      .map((part) => part.text);

  it("marks a question and nothing else, and the pieces put back together are the text exactly", () => {
    const text =
      "I found two homes in Velachery. Would you like me to prepare an enquiry about one of them?";
    expect(questions(text)).toEqual(["Would you like me to prepare an enquiry about one of them?"]);
    expect(
      sentenceParts(text)
        .map((part) => part.text)
        .join(""),
    ).toBe(text);
  });

  it("does not end a sentence at a price or an area: 1.29 Cr and 1,420 sq ft stay inside their sentence", () => {
    const text =
      "The flat is ₹1.29 Cr for 1,420 sq ft. Is that within your budget? The gap is ₹67.4 L.";
    expect(questions(text)).toEqual(["Is that within your budget?"]);
    expect(
      sentenceParts(text)
        .map((part) => part.text)
        .join(""),
    ).toBe(text);
  });

  it("takes each question of several, and a question at the very end", () => {
    expect(questions("Which area? What is your budget? Buy or rent?")).toEqual([
      "Which area?",
      "What is your budget?",
      "Buy or rent?",
    ]);
  });

  it("marks a question in Tamil and in Tanglish, which end with the same mark", () => {
    expect(questions("உங்கள் பட்ஜெட் என்ன? நன்றி.")).toEqual(["உங்கள் பட்ஜெட் என்ன?"]);
    expect(questions("Budget evvalavu? Sari.")).toEqual(["Budget evvalavu?"]);
  });

  it("marks nothing in a text with no question, in an empty text, or when a question mark is not at a sentence end", () => {
    expect(questions("Here you go.")).toEqual([]);
    expect(sentenceParts("")).toEqual([]);
    expect(questions("Is this 2?5 BHK a typo and fine")).toEqual([]);
  });
});

describe("UT-ai-chat-context-field: what the last answer showed (ADR-180)", () => {
  const answer = (
    references: Extract<ChatEntry, { role: "assistant" }>["references"],
    replaced = false,
  ): ChatEntry => ({
    id: "a1",
    role: "assistant",
    text: "Here you go.",
    notes: [],
    references,
    replaced,
  });

  it("reads the homes and projects of the newest answer, in order, and nothing from an older one or a replaced one", () => {
    const shown = answer([
      { kind: "home", homeId: "k3x9a2bd", slug: "one" },
      { kind: "project", slug: "kadal-vista" },
      { kind: "home", homeId: "m4y8b3ce", slug: "two" },
    ]);
    expect(shownRecords([shown])).toEqual({
      homes: ["k3x9a2bd", "m4y8b3ce"],
      projects: ["kadal-vista"],
    });
    expect(shownRecords([shown, user("u2", "and?")])).toEqual({ homes: [], projects: [] });
    expect(
      shownRecords([answer([{ kind: "home", homeId: "k3x9a2bd", slug: "one" }], true)]),
    ).toEqual({
      homes: [],
      projects: [],
    });
    expect(shownRecords([])).toEqual({ homes: [], projects: [] });
  });

  it("sends the shown ids beside the page's context, ids only and at most six of each", () => {
    expect(
      contextField({ home: "p6a2d5ej" }, [], {
        homes: ["a", "b", "c", "d", "e", "f", "g"],
        projects: ["kadal-vista"],
      }),
    ).toEqual({
      context: {
        home: "p6a2d5ej",
        shownHomes: ["a", "b", "c", "d", "e", "f"],
        shownProjects: ["kadal-vista"],
      },
    });
    expect(contextField(null, [], { homes: [], projects: [] })).toEqual({});
  });
});

describe("UT-ai-chat-context-field: the context sent with a message", () => {
  it("sends the page's context unchanged when no home is ticked", () => {
    expect(contextField(null, [])).toEqual({});
    expect(contextField({ home: "k3x9a2bd" }, [])).toEqual({ context: { home: "k3x9a2bd" } });
  });

  it("adds the ticked ids as compare, ids only and at most three", () => {
    expect(contextField(null, ["k3x9a2bd", "m4y8b3ce"])).toEqual({
      context: { compare: ["k3x9a2bd", "m4y8b3ce"] },
    });
    expect(contextField({ home: "p6a2d5ej" }, ["a", "b", "c", "d"])).toEqual({
      context: { home: "p6a2d5ej", compare: ["a", "b", "c"] },
    });
  });
});

describe("UT-ai-chat-more-of: the answer a Show more answer continues", () => {
  const more: ChatEntry = {
    id: "a2",
    role: "assistant",
    text: "Words",
    notes: [],
    references: [{ kind: "project", slug: "kadal-vista" }],
    moreOf: "a1",
    replaced: false,
  };

  it("is kept in the tab and read back", () => {
    const storage = memoryStorage();
    saveChat(storage, { ...EMPTY_CHAT, entries: [user("u1", "Show more"), more] });
    expect(loadChat(storage).entries.at(-1)).toMatchObject({ id: "a2", moreOf: "a1" });
  });

  it("is optional, so a chat kept before it existed still loads", () => {
    const storage = memoryStorage();
    saveChat(storage, { ...EMPTY_CHAT, entries: [user("u1", "Hello"), assistant("a1", "Hi")] });
    expect(loadChat(storage).entries).toHaveLength(2);
  });
});

describe("chatForViewer: whose kept chat it is (AI-BUG-003)", () => {
  const TAG_A = "tagOfAccountA0000000aa";
  const TAG_B = "tagOfAccountB0000000bb";
  const kept = (extra: Partial<StoredChat>): StoredChat => ({
    version: 1,
    entries: [user("u1", "my question"), assistant("a1", "an answer")],
    draft: "",
    gate: false,
    account: false,
    ...extra,
  });

  it("keeps the viewer's own chat", () => {
    expect(chatForViewer(kept({ owner: TAG_A, account: true }), TAG_A)?.entries).toHaveLength(2);
    expect(chatForViewer(kept({ owner: GUEST_OWNER }), GUEST_OWNER)?.owner).toBe(GUEST_OWNER);
  });

  it("drops another account's chat, for an account or a guest", () => {
    expect(chatForViewer(kept({ owner: TAG_A, account: true }), TAG_B)).toBeNull();
    expect(chatForViewer(kept({ owner: TAG_A, account: true }), GUEST_OWNER)).toBeNull();
  });

  it("keeps a guest's chat for the account the guest signs in to, and tags it", () => {
    const mine = chatForViewer(kept({ owner: GUEST_OWNER, gate: true, state: "s.t" }), TAG_A);
    expect(mine?.owner).toBe(TAG_A);
    expect(mine?.account).toBe(true);
    expect(mine?.gate).toBe(true);
    expect(mine?.state).toBe("s.t");
  });

  it("treats a chat kept before the tag as a guest's for a guest, and drops it for an account", () => {
    expect(chatForViewer(kept({}), GUEST_OWNER)?.owner).toBe(GUEST_OWNER);
    expect(chatForViewer(kept({}), TAG_A)).toBeNull();
    expect(chatForViewer(kept({ account: true }), GUEST_OWNER)).toBeNull();
  });

  it("gives anyone an empty chat, without the state of whoever had it", () => {
    const empty = chatForViewer(kept({ entries: [], owner: TAG_A, state: "s.t" }), TAG_B);
    expect(empty).toEqual({ ...EMPTY_CHAT, owner: TAG_B, account: true });
  });

  it("reads the tag back from the tab and refuses one that is not a tag", () => {
    const storage = memoryStorage(JSON.stringify(kept({ owner: TAG_A })));
    expect(loadChat(storage).owner).toBe(TAG_A);
    const bad = memoryStorage(JSON.stringify(kept({ owner: "not a tag!" })));
    expect(loadChat(bad)).toEqual(EMPTY_CHAT);
  });
});
