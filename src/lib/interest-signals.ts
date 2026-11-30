/**
 * Browser-side signals the buyer interest notice listens to (ADR-226), kept here so the chat, the save heart and the
 * notice share them without importing each other. Nothing here sends anything anywhere.
 *
 * - `INTEREST_EVENT`: something just earned points (a page, a save, a comparison), so the notice may ask the server.
 * - `CHAT_IDLE_EVENT`: the chat finished answering; its points are written just after, so the notice asks a moment later.
 * - `setChatBusy` / `isChatBusy`: whether the chat is answering now; the notice never shows while it is.
 * - `CHAT_STORAGE_KEY` and `storedChatState()`: the conversation the chat keeps in this tab, and the signed state in it
 *   (ADR-206). The notice sends the state back so the server, which checks the signature, can skip the homes the chat
 *   already offered in this conversation.
 */

export const INTEREST_EVENT = "findsprop:interest";
export const CHAT_IDLE_EVENT = "findsprop:chat-idle";

/** Where the chat keeps its conversation in this tab (`sessionStorage`). */
export const CHAT_STORAGE_KEY = "findsprop:ai-chat:v1";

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

/** The signed chat state kept in this tab, or null. Never throws: a tab that refuses storage simply has none. */
export function storedChatState(): string | null {
  try {
    const raw = window.sessionStorage.getItem(CHAT_STORAGE_KEY);
    if (raw === null) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null || !("state" in parsed)) return null;
    const state = (parsed as { state: unknown }).state;
    return typeof state === "string" && state.length <= 32_000 ? state : null;
  } catch {
    return null;
  }
}
