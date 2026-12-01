# ADR-228 · The AI chat reads the saved list and saves or removes in words

- Status: Accepted. Owner in chat, 30 Nov 2026: PR 3 of `SAVED_AND_ENQUIRIES_PLAN.md` approved; the chat may save or remove a home or project when the customer asks in words, without a confirm card (question 3).
- Date: 2026-11-30
- Related: ADR-128 (the AI chat: tools, propose tools, the context names no person), ADR-180 (page context: the last answer's cards), ADR-206 (the chat's requirements state), ADR-226 (buyer interest), ADR-227 (saved projects)
- Class: C2. Two new chat tools, a new tool kind, a new tool error code, a new stream event, the system prompt.

## Context

The chat could not read `saved_properties`, so "what is in my saved list?" and "compare this with my saved home" failed, and the prompt told the model it could not change saved homes; the model then told customers to save a project "from its project page", where there was no heart until ADR-227.

## Decision

1. **`get_saved`** (kind `read`, signed-in only, else `sign_in_required`): the customer's own saved homes and projects in one list, newest saved first (ADR-227), at most 10 items with the `total`, each with what a card needs (a home's id, type, size, price text; a project's slug, price text, BHK sizes) and the listed name under `untrustedText`. The list is read as the session (the database's row rules), each item through the public page's own cached read; one no longer listed is left out. Its cards are drawn. To compare with a saved one, the model passes the ids to the existing `compare_properties` or `compare_projects`: no new compare code.
2. **`save_listing`** (new kind `write`, which runs alone in its round like a propose tool): saves or removes one home (`homeId`) or project (`slug`) for the account in the server-side session, through the same saving rules and database row rules as the heart (a verified phone, a live listing, twice is once). No confirm card: it changes only the customer's own list and one tap on the heart undoes it. It acts only on a home or project **shown in this chat**, else the new error `not_shown`; one not listed now is `not_available`. A save draws the item's card (with its heart); a removal draws none.
3. **What "shown" means.** `ToolContext.shown(key)` answers yes or no for `home:ID` / `project:SLUG`: the page context (the page the chat was opened from, the compared homes, the last answer's cards, ADR-180, already checked against what is listed), the chat's signed state (the searches' `seen` ids and the `offered` ones, ADR-206), and what a tool returned in an earlier round of this message. It names no person: only listing ids.
4. **Who is asking.** Like the propose tools, both tools read the customer only from the server-side session (the cookie session's own database client); the model's input names no person and `ToolContext` still holds no id, phone or session.
5. **The hearts follow.** After a message where `save_listing` succeeded, the stream carries a `saved` event (no data); the chat island raises a counter and the page's `SavedSync` reads the saved list again, so every heart shows the change.
6. **Buyer interest.** A save by `save_listing` earns the item "saved" with `source: "chat"` (ADR-226), from the card the tool returned; a removal earns nothing.
7. **The prompt** no longer lists "change saved homes" among the things the chat cannot do; the tool descriptions carry the rules. The prompt is about 14,000 characters (ceiling 15,000, unchanged). The tool list grows to about 33,600 characters, so its ceiling moves from 32,000 to 35,000 (and the longest list's from 35,000 to 38,000), as for earlier new tools (ADR-176, ADR-212). Prompt version `2026-11-30.1`.

## Consequences

- Production needs ADR-227's migration `20261130150000_saved_projects.sql` (the saved projects the tools read and write); this change adds none.
- No new visitor-facing words: the model's answers are its own, and the hearts and toasts are unchanged.

## Tests

`UT-ai-saved-tools` (both tools: signed-in only, the merged list cut at 10, kinds, not listed, not shown, exactly one id, a verified phone, save and remove through the saving rules, cards), `UT-ai-shown` (the page context keys and the remembered searches and offers), the agent's run-alone and earlier-round tests for a `write` tool, the chat points for a save, the registry's checks over the two new tools, the island's `saved` event and the saved state's read again.
