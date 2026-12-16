# ADR-249 · The AI chat remembers a signed-in buyer, with consent

- Status: Accepted. Owner decisions in chat on 13 Dec 2026 (`AI_FIRST_TIME_BUYER_PLAN.md`, step 5a), approved for build the same day under the standing approval of 14 Nov 2026.
- Date: 2026-12-13
- Amends: ADR-206 (the signed chat state gains `askedMemory`), ADR-205 (two nudges inside a tier; the paid-first order is unchanged)
- Related: ADR-227 and ADR-228 (saved homes and projects), ADR-226 (buyer interest points), ADR-128 (tools and the output check)
- Class: C2 (a migration, personal data, consent wording), pre-approved. Behind `FLAG_AI_BUYER_MEMORY`, off by default.

## Context

Each chat started from nothing. A buyer who came back had to say again where, what and for how much, and was shown homes they had already turned down. The owner wants the chat to carry on from where the buyer stopped, but only for a signed-in customer who agreed, and the buyer must be able to see and clear it in the chat itself.

The owner's decisions (13 Dec 2026):

- Signed-in customers only, with consent, across visits.
- The buyer sees and clears the memory only in the chat. There is no settings page for it.
- Opening a card is not a like.
- The question, the buttons and the forget line use the owner's exact words.
- A "No, thanks" is not asked again for 90 days.
- It never holds income, a phone number, an email address or message text.

## Decision

1. **One row per customer**, `customer_search_needs` (migration `20261213120000_customer_search_needs.sql`).
   - It holds the needs (areas, city, kinds, bedrooms, budget, buy or rent, project status, move-in time, a short family or office note), `liked` and `skipped` lists of public listing keys (at most 30 each, newest first) and the kinds liked.
   - It also holds `consented_at`, `declined_at` and `updated_at`, plus `email_matches` (false; for step 5b).
   - Row rules: the customer reads and deletes their own row only. Nobody else reads it, the admin included. Clients cannot insert or update; three security definer functions on `auth.uid()` do that:
     - `buyer_memory_answer(remember)`: a yes records consent. A no deletes everything and keeps only `declined_at`. Both are audited (`consent.buyer_memory`).
     - `buyer_memory_learn(...)`: merges what a message learned, and does nothing without consent.
     - `buyer_memory_forget()`: deletes the row. Audited (`consent.buyer_memory_forget`).
   - Check constraints repeat the code's rules: nothing but a decline is stored without consent; known values only; and a note with no `@`, no run of five digits, no `₹` and no word about pay or money.
2. **The question, in the chat, with the existing parts.**
   - When: after the first answer in a chat that ran a search, for a signed-in customer with no row, or with a decline older than 90 days.
   - How: the fixed notice line `ai.memory.ask` and two reply buttons, `ai.replies.rememberYes` and `ai.replies.rememberNo`. These take the place of the other buttons on that answer. No new component.
   - Once per chat: the signed state records `askedMemory`.
   - Pressing a button sends `memory: "yes" | "no"` with the message, as Show more sends `more: true`. The server records the answer before the model runs. The model never records consent; the prompt tells it never to ask the question itself.
3. **What it learns, from facts only.** It learns after the answer, through the customer's own session; a failure is logged with no values.
   - The needs come from the filters of the search the message ran. Free words (`keyword`) and a place searched around are never kept.
   - Liked: homes and projects saved in the chat (`save_listing`) or on the site (the hearts), and those an enquiry or a site visit was prepared for. Then the kinds of up to five new likes.
   - Skipped: the model's `note_not_for_me` tool, for a home or project shown in this chat.
   - The move-in time and the note: `note_buyer_need`. The code refuses a note that holds a contact, a long number or words about pay or money.
4. **Using it.**
   - A prompt section, "What you know about this buyer", lists the needs only: no ids, values quoted as data. On a new visit with needs, the AI welcomes the buyer back and offers to see what is new.
   - The memory tools (`note_not_for_me`, `note_buyer_need`, `forget_me`) are offered only to a customer who agreed. The fixed list of `AI_CHAT_TOOLS` is unchanged.
   - Ranking, inside a tier only:
     - a skipped listing sorts after the others of its tier;
     - a liked kind adds `AI_RANKING_LIKED_KIND_BONUS` (4) to relevance;
     - the tier order (ADR-205) always comes first.
5. **See and clear.** Asked what it remembers, the AI lists the needs from its prompt section. "Forget it" calls `forget_me`, which deletes the row, and the fixed line `ai.memory.forgotten` shows after the answer. Nothing of that message is learned again.

## Consequences

- No service role and no new server action: the store uses the customer's own session, so `security.md`'s allow-list and `action-access.test.ts` are unchanged. Logs record only whether a button said yes, never a need value.
- The longest system prompt grows by about 1,400 characters, and the tool list by about 2,200 for a customer who agreed. The ceilings in `prompts/__tests__/fixed-cost.test.ts` are raised (owner rule: quality over cost):
  - `LONGEST_PROMPT_EXTRA`: 2,800 to 4,300 (longest prompt measured 24,491 against 25,300, after steps 3 and 4);
  - the longest tool list: 40,000 to 42,500 (measured 41,512).
  - The plain prompt (19,347) and the fixed list (36,598) are unchanged. Prompt version `2026-12-13.5`.
- One more read of the customer's own row per signed-in message while the flag is on, and one write after an answer that learned something.
- The privacy policy needs a paragraph before the flag is turned on. The draft is in the handover, for the owner's lawyer.
- Step 5b (daily match emails) can use `email_matches` and the needs. It needs its own consent words and its own decision.
