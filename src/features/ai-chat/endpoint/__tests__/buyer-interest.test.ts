import { describe, expect, it, vi } from "vitest";
import { textTurn, toolCallTurn } from "@/server/ai";
import type { AgentDone } from "../../agent-types";
import { chatRequest, createHarness, HOME_ID, readEvents, say, SIGNED_IN } from "./harness";

// UT-buyer-interest-chat-unchanged (ADR-226): recording buyer interest points never changes the chat. The model gets
// the same system prompt and the same tools, and the customer the same events, with the recorder present (the flag
// on) and absent (the flag off). The recorder gets the agent's result after the answer, for a signed-in customer only.

const { handleAiChat } = await import("../handler");

const SCRIPT = () => [
  toolCallTurn([{ id: "call-1", name: "lookup_home", input: { id: "any" } }]),
  textTurn(`Here is a flat for you. [[home:${HOME_ID}]]`),
];

async function run(withRecorder: boolean, signedIn: boolean) {
  const harness = createHarness({ script: SCRIPT() });
  if (signedIn) harness.session = SIGNED_IN;
  const recordInterest = vi.fn(async () => undefined);
  const deps = withRecorder ? { ...harness.deps, recordInterest } : harness.deps;
  const events = await readEvents(
    await handleAiChat(chatRequest(say("show me a flat in adyar")), deps),
  );
  return { harness, events, recordInterest };
}

describe("UT-buyer-interest-chat-unchanged: the chat is the same with and without points", () => {
  it("sends the model the same prompt and tools, and the customer the same events", async () => {
    const on = await run(true, true);
    const off = await run(false, true);
    expect(on.harness.provider.calls.length).toBe(off.harness.provider.calls.length);
    on.harness.provider.calls.forEach((call, index) => {
      const other = off.harness.provider.calls[index];
      expect(call.system).toBe(other?.system);
      expect(call.tools).toEqual(other?.tools);
      expect(call.messages).toEqual(other?.messages);
    });
    const withoutIds = (events: typeof on.events) =>
      events.map((event) => (event.type === "start" ? { type: "start" } : event));
    expect(withoutIds(on.events)).toEqual(withoutIds(off.events));
  });

  it("hands the signed-in customer's result to the recorder after the answer", async () => {
    const { recordInterest } = await run(true, true);
    expect(recordInterest).toHaveBeenCalledTimes(1);
    const [userId, agent] = recordInterest.mock.calls[0] as unknown as [string, AgentDone];
    expect(userId).toBe(SIGNED_IN.userId);
    expect(agent.toolUses).toEqual([
      {
        tool: "lookup_home",
        cards: [{ kind: "home", homeId: HOME_ID, slug: "test-flat" }],
        offer: null,
      },
    ]);
  });

  it("records nothing for a visitor who is not signed in", async () => {
    const { recordInterest } = await run(true, false);
    expect(recordInterest).not.toHaveBeenCalled();
  });

  it("keeps the answer when the recorder fails", async () => {
    const harness = createHarness({ script: SCRIPT() });
    harness.session = SIGNED_IN;
    const deps = {
      ...harness.deps,
      recordInterest: vi.fn(async () => {
        throw new Error("database down");
      }),
    };
    const events = await readEvents(await handleAiChat(chatRequest(say("a flat")), deps));
    expect(events.at(-1)).toEqual({ type: "done", outcome: "answered" });
  });
});
