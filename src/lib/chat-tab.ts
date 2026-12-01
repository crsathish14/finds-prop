import { dropDraftsOf } from "./form-draft";

/**
 * What the AI chat keeps in this tab's `sessionStorage`, and how it is forgotten (AI-BUG-003). Every key the chat owns
 * starts with `CHAT_TAB_PREFIX`: the conversation with its draft, gate and signed state (`chat-model.ts`) and the home
 * page's question (`home-question.ts`). The message of a confirm card kept for the return from signing in again is a
 * form draft named `CHAT_CONFIRM_DRAFT_NAME` (`form-draft.ts`). The hints that only remember a click or a swipe are not
 * the chat's words and are left alone.
 *
 * It lives in `lib/` so that sign-out (the auth feature) can forget the chat without importing the chat feature.
 */
export const CHAT_TAB_PREFIX = "findsprop:ai-chat:";

/** The form-draft name of a confirm card's message, kept while the customer signs in again. */
export const CHAT_CONFIRM_DRAFT_NAME = "ai-chat-confirm";

/**
 * Removes everything the chat kept in this tab, so the next person to sign in on it starts with an empty chat. Called
 * on every sign-out from the browser. Storage that is blocked has nothing to remove; nothing here ever throws.
 */
export function forgetChatTab(): void {
  try {
    const storage = window.sessionStorage;
    const keys: string[] = [];
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      if (key?.startsWith(CHAT_TAB_PREFIX) === true) keys.push(key);
    }
    for (const key of keys) storage.removeItem(key);
  } catch {
    // Without storage the chat kept nothing.
  }
  dropDraftsOf(CHAT_CONFIRM_DRAFT_NAME);
}
