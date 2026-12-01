import type { ConfirmCard } from "../confirm/confirm-card";
import type { CardReference, SourceReference } from "../tools/types";

/**
 * What the endpoint streams (ADR-128 section 4, "stream: text deltas, cards, ..."). The body is newline-delimited
 * JSON (`application/x-ndjson`): one event per line, each a complete JSON object, in this order:
 *
 *   start, then any of status / notice / text / card / source / link / confirm / replies / see_all / state, then exactly
 *   one done.
 *
 * `replace` swaps the whole message for a fixed line (a blocked answer, or a turn that could not finish); nothing
 * but `done` follows it. Every sentence is fixed wording from `en.json` that the server has already turned into
 * text, so the browser needs no key of its own. Text and cards are checked by the output guard before they get here.
 * A card is only a reference (a home's public id and slug, or a project's slug): the page draws the card and builds
 * the link itself, and the model never writes one. A `confirm` event is the confirm card of a propose tool (AI-P6-T02):
 * the server built it from the signed proposal and the customer's account, after the answer has passed the output
 * check, and never when the answer was replaced.
 */
export type ChatStreamEvent =
  | { readonly type: "start"; readonly requestId: string }
  /** The fixed "Searching…" while tools run. */
  | { readonly type: "status"; readonly text: string }
  /** A checked, plain-text piece of the answer (or a fixed refusal). */
  | { readonly type: "text"; readonly text: string }
  | { readonly type: "card"; readonly reference: CardReference }
  /**
   * An article or a question of the site the answer drew on (ADR-143 section 6.5): the server built the address from the
   * id a content tool returned, and the title is the one the read gave. The page draws the "Sources" row from these.
   */
  | {
      readonly type: "source";
      readonly kind: SourceReference["kind"];
      readonly title: string;
      readonly href: string;
    }
  /** A page of the site (`site-links.ts`): the server built the label and the path from the table. */
  | { readonly type: "link"; readonly key: string; readonly text: string; readonly href: string }
  /** The confirm card for an enquiry or a site visit: `ready` to send, or the sign-in prompt. */
  | { readonly type: "confirm"; readonly card: ConfirmCard }
  /**
   * The reply buttons under the answer (ADR-175): fixed wording the server picked from what the turn returned. A click
   * sends the same words as the customer's next message.
   */
  | {
      readonly type: "replies";
      readonly items: readonly { readonly key: string; readonly text: string }[];
    }
  /**
   * The "See all" link under a home search (ADR-206): the results page with the search's filters, built by the server
   * (`state/see-all.ts`); the words are fixed wording from `en.json`.
   */
  | { readonly type: "see_all"; readonly text: string; readonly href: string }
  /**
   * The requirements state for the next message (ADR-206): a token signed by the server, sent back as it is with the next
   * message. It holds filters and listing ids only, never a person; the browser cannot read or change what it means.
   */
  | { readonly type: "state"; readonly token: string }
  /** The chat saved or removed a home or project (ADR-228): the page reads its hearts again. It carries nothing. */
  | { readonly type: "saved" }
  /** A fixed note beside the answer: "I removed personal details", the cap note, the disclaimer. */
  | { readonly type: "notice"; readonly key: string; readonly text: string }
  /** Swap the message for this line. `href` is a link built by code (the fixed fallback offers the search page). */
  | {
      readonly type: "replace";
      readonly key: string;
      readonly text: string;
      readonly href?: string;
    }
  | { readonly type: "done"; readonly outcome: Exclude<ChatOutcome, "rate_limited"> };

/**
 * How a message ended, as the usage row and the browser see it:
 * `answered` and `limit` (a limit forced a shorter answer) have text; `refused` is a fixed reply from the input check
 * (no model call); `blocked` is an answer the output check replaced; `fallback` is a turn that could not finish;
 * `aborted` is a customer who left; `error` is an unexpected failure; `rate_limited` is a message a limit refused
 * (only in the usage row: no stream is sent, the answer is the JSON failure of `responses.ts`).
 */
export type ChatOutcome =
  "answered" | "limit" | "refused" | "blocked" | "fallback" | "aborted" | "error" | "rate_limited";

const encoder = new TextEncoder();

/** One event as the bytes of its line. */
export function encodeChatEvent(event: ChatStreamEvent): Uint8Array {
  return encoder.encode(`${JSON.stringify(event)}\n`);
}
