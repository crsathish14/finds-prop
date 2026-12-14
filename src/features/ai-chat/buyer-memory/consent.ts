import type { Translate } from "@/lib/format";

/**
 * The question whether to remember a buyer, and its two buttons (ADR-249, owner-approved words, 13 Dec 2026). The
 * server sends the question as a fixed notice line and the buttons as fixed reply buttons, the same parts every other
 * fixed line and button uses. A press sends the button's words as the customer's message, like any button, and also
 * `memory: "yes"` or `"no"` in the request (as Show more sends `more`), so the server records the answer from the press
 * itself and never from what the model reads in a message.
 */

/** The `en.json` keys, written out as literals so the message check finds each one in use. */
export const MEMORY_MESSAGE_KEYS = {
  ask: "ai.memory.ask",
  forgotten: "ai.memory.forgotten",
  rememberYes: "ai.replies.rememberYes",
  rememberNo: "ai.replies.rememberNo",
} as const;

/** The button names, and the answer each one sends with its press. */
export const MEMORY_REPLY_ANSWERS = { rememberYes: "yes", rememberNo: "no" } as const;
export type MemoryAnswer = (typeof MEMORY_REPLY_ANSWERS)[keyof typeof MEMORY_REPLY_ANSWERS];

/** The answer a button press carries, or undefined for any other button. */
export function memoryAnswerOf(replyKey: string): MemoryAnswer | undefined {
  return replyKey === "rememberYes" || replyKey === "rememberNo"
    ? MEMORY_REPLY_ANSWERS[replyKey]
    : undefined;
}

/** What the request carries: only "yes" or "no" is an answer; anything else is none. */
export function readMemoryAnswer(value: unknown): MemoryAnswer | null {
  return value === "yes" || value === "no" ? value : null;
}

/** The two buttons under the question. */
export function consentReplies(translate: Translate): { key: string; text: string }[] {
  return [
    { key: "rememberYes", text: translate(MEMORY_MESSAGE_KEYS.rememberYes) },
    { key: "rememberNo", text: translate(MEMORY_MESSAGE_KEYS.rememberNo) },
  ];
}
