/**
 * Browser-side signals the buyer interest notice listens to (ADR-226), kept here so the chat, the save heart and the
 * notice share them without importing each other. Nothing here sends anything anywhere.
 *
 * - `INTEREST_EVENT`: something just earned points (a page, a save, a comparison), so the notice may ask the server.
 * - `CHAT_IDLE_EVENT`: the chat finished answering; its points are written just after, so the notice asks a moment later.
 * - `setChatBusy` / `isChatBusy`: whether the chat is answering now; the notice never shows while it is.
 */

export const INTEREST_EVENT = "findsprop:interest";
export const CHAT_IDLE_EVENT = "findsprop:chat-idle";

let chatBusy = false;

export function setChatBusy(busy: boolean): void {
  const wasBusy = chatBusy;
  chatBusy = busy;
  if (wasBusy && !busy && typeof window !== "undefined") {
    window.dispatchEvent(new Event(CHAT_IDLE_EVENT));
  }
}

export function isChatBusy(): boolean {
  return chatBusy;
}

/** Tells the notice that something just earned points. */
export function signalInterest(): void {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(INTEREST_EVENT));
}
