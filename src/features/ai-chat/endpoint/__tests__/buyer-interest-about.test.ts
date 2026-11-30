import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { textTurn, toolCallTurn } from "@/server/ai";
import type { AgentDone } from "../../agent-types";
import type { AiChatTool } from "../../tools/types";
import { chatRequest, createHarness, readEvents, say, SIGNED_IN } from "./harness";

// AI-BUG-002 (ADR-226): the customer looks a home up in one message and asks for its EMI in the next, where the model
// runs only `calculate_emi`. The signed chat state carries the home the chat was about, and the recorder of the second
// message gets it. The homes are made up.

vi.mock("server-only", () => ({}));
vi.mock("@/server/env", () => ({
  env: { RATE_LIMIT_HMAC_SECRET: "a-made-up-secret-of-thirty-two-chars!" },
}));

const { handleAiChat } = await import("../handler");
const { chatInterestItems } = await import("../../interest-points");

const LOOKED_UP = "q2w3e4r5";

const anyInput = z.object({ id: z.string().nullable() });
const anyOutput = z.object({ ok: z.boolean() });

/** A stand-in for `get_property`: returns one made-up home. */
const getProperty: AiChatTool<z.infer<typeof anyInput>, z.infer<typeof anyOutput>> = {
  name: "get_property",
  kind: "read",
  description: "Looks up a made-up home, for the endpoint tests.",
  input: anyInput,
  output: anyOutput,
  async run() {
    return {
      output: { ok: true },
      references: [{ kind: "home", homeId: LOOKED_UP, slug: "made-up-flat" }],
    };
  },
};

/** A stand-in for `calculate_emi`: names no home, as the real tool. */
const calculateEmi: AiChatTool<z.infer<typeof anyInput>, z.infer<typeof anyOutput>> = {
  name: "calculate_emi",
  kind: "read",
  description: "Works out a made-up EMI, for the endpoint tests.",
  input: anyInput,
  output: anyOutput,
  async run() {
    return { output: { ok: true }, references: [] };
  },
};

function tokenOf(events: readonly { type: string }[]): string | undefined {
  const event = events.find((item) => item.type === "state") as { token: string } | undefined;
  return event?.token;
}

async function send(
  script: Parameters<typeof createHarness>[0],
  text: string,
  state?: string,
): Promise<{ events: { type: string }[]; recorded: unknown[][] }> {
  const harness = createHarness(script);
  harness.session = SIGNED_IN;
  const recordInterest = vi.fn(async () => undefined);
  const deps = { ...harness.deps, tools: [getProperty, calculateEmi], recordInterest };
  const body = JSON.stringify({ messages: say(text), ...(state === undefined ? {} : { state }) });
  const events = await readEvents(await handleAiChat(chatRequest(say(text), { body }), deps));
  return { events, recorded: recordInterest.mock.calls as unknown[][] };
}

describe("UT-buyer-interest-chat-points: EMI in the message after the lookup (AI-BUG-002)", () => {
  it("hands the home of the earlier message to the recorder of the EMI message", async () => {
    const first = await send(
      {
        script: [
          toolCallTurn([{ id: "call-1", name: "get_property", input: { id: "any" } }]),
          textTurn("Here is the flat."),
        ],
      },
      "tell me about this flat",
    );
    expect(first.recorded[0]?.[3]).toBeNull();
    const token = tokenOf(first.events);
    expect(token).toEqual(expect.any(String));

    const second = await send(
      {
        script: [
          toolCallTurn([{ id: "call-2", name: "calculate_emi", input: { id: null } }]),
          textTurn("The EMI is worked out."),
        ],
      },
      "what is the EMI?",
      token,
    );
    const [, agent, , aboutBefore] = second.recorded[0] as [string, AgentDone, string, string];
    expect(aboutBefore).toBe(`home:${LOOKED_UP}`);
    expect(chatInterestItems(agent, aboutBefore)).toEqual([
      { kind: "home", key: LOOKED_UP, action: "emi", source: "chat" },
    ]);
  });
});
