# ADR-175 · AI search reply buttons

- Status: Accepted, partly changed by ADR-204 (no Enquire button under a list). (The owner agreed on 23 Nov 2026 that the chat shows reply buttons under answers; the button wording below is **draft and waits for the owner's approval**).
- Date: 2026-11-23
- Related: ADR-174 (conversation and enquiry offers), ADR-128 (the endpoint and the stream)
- Class: C1. A new stream event and a small screen change in the AI search only (`/ai-search` and the chat opened from the home page AI search bar). No migration, no dependency, no change to what the assistant may do.

## Context

After any answer the chat showed nothing to click. The example chips appear only on the empty screen. The owner wants the assistant to lead the customer to the next step (an enquiry, an EMI sum, similar homes) with one tap.

## Amended 29 Nov 2026: buttons written by the AI

Owner decision (HOMES_AND_PROJECTS_PLAN.md, approved): after the checked answer, one small extra call asks the model for up to three next messages, through one tool it must call (`suggest_replies`, `tool_choice: "required"`), so the answer has a fixed shape rather than markers in the text. Code checks each one (`endpoint/suggestions.ts`): at most 60 characters; nothing saying it is sent, booked, confirmed or done; no link, email or phone; no number or capitalised name that is not in the customer's message or the answer; no best, cheapest or largest claim; no repeat. At most four buttons show: one fixed button (the enquiry about the record opened, else the first area, else compare) and the suggestions. When the switch `AI_SUGGESTED_REPLIES_ON` is off, or the call fails or takes longer than 6 seconds, the fixed buttons show as before. The call's tokens count in the message's usage row. Suggestions are never stored; a click only sends the words as the customer's message.

## Decision

- **The server picks the buttons; the model does not write them.** This model does not reliably write markers (that is why cards became automatic), so a design that needs it to write buttons would show them half the time. `endpoint/replies.ts` (`pickReplies`) reads what the turn returned (the records the tools named, the tools that ran, whether a proposal was made) and picks fixed, translated wording from `en.json` (`ai.replies.*`).
- **Which buttons.**
  - one home shown: "Enquire about this home", "Work out the EMI", "Show similar homes";
  - several homes shown: "Enquire about one of these", "Compare these homes", "Show more";
  - one project shown: "Enquire about this project", "Book a site visit";
  - nothing found, several projects, a mix of homes and projects, an EMI sum, a comparison, an answer shortened by a limit, a refusal or notice, a replaced answer, or a turn that ended with a confirm card: **no buttons**.
- **A new stream event** `{ type: "replies", items: [{ key, text }] }` (at most three), sent after the checked answer and after any confirm card, and never after a `replace`. The browser reads it with the same closed-set check as every other event (a list that is too long, or an item that is not a `key` and a `text`, is ignored).
- **A click sends the button's words as the customer's next message**, exactly as if they had typed them. A button never sends an enquiry, a visit request or anything else: "Enquire about this home" only makes the assistant prepare the card (ADR-174), and only the customer pressing Send on the card sends it. No button is worded as something already done.
- **Where and how they show.** Under the newest answer only, in a labelled list (`aria-label` "Quick replies") of the existing `Chip` component, laid out like the example chips. They are hidden while an answer is being written, while the sign-in gate is up, and while a limit has the composer off. A button the customer clicked is gone with the next answer. The buttons are kept with the answer in the tab's storage (they hold only fixed wording), so a reload still shows them under the last answer.

## Alternatives not taken

- **The model writes the buttons** (a marker or a list at the end of its answer): unreliable with this model, and a button the model invented could say anything.
- **Buttons under every answer, kept in the history:** older buttons would offer steps the conversation has moved past.
- **Buttons that call an action directly** (an "Enquire" that opens the confirm card without a message): skips the assistant's chance to put the customer's needs into the message (ADR-174) and would be a second path to a card.

## Consequences

- The chat gains one event and one small list under the latest answer. The screenshot baselines of the chat page may change; they are updated from CI in their own commit.
- "Work out the EMI" and "Show similar homes" send a message that does not say which home; the assistant uses the conversation to know. If that proves too loose, the next step is to put the home's name in the sent text.
- **Draft customer-facing wording, awaiting approval:** the eight button labels and the list label in `en.json` under `ai.replies`.

## Amendment, 29 Nov 2026: a button with a blank fills the box

On dev the AI's suggestions included "My budget is ₹___ per month." and "I need ___ bedrooms."; a click sent the blank as it was. The owner asked that such a button let the customer edit before sending.

- A button whose words hold a blank (two or more underscores, `chat/fill-in.ts`) is **not sent**: its words go into the message box, the cursor is put there with the blank selected, and the customer types the value over it and presses Send. Words already in the box are replaced, as with the example chips.
- A button without a blank still sends its words at once, as above. Nothing is sent without the customer pressing Send.
- The suggestion call is told it may write `___` where the customer must give a value.

Tests: `UT-ai-chat-fill-in`; the chat page test "puts a button with a blank in the box".

## Amendment, 13 Dec 2026: a button names only what is listed

AI first-time buyer plan, step 1 (owner, 13 Dec 2026). On dev, "plots in Nungambakkam" found none, and the chat offered a button "plots in Tambaram", where none are listed either. The button call saw only the customer's message and the answer, and the check only asked that a capitalised word appear in them, so a place the answer named from memory came back as a button with nothing behind it. The owner's rule: behaviour lives in the prompt, and code supplies facts and safety checks.

- **Facts, collected by code during the turn** (`listed-stock.ts`, fed by the agent loop from every tool result that came back with data): what this message's searches found listed, as at most 15 entries of an area (a locality, a zone or the place searched), a city, the kinds of property and a count. They come from `search_properties` and `search_projects` (the area's total, the cards shown and their own kind, the projects with the kinds asked, the listing slightly above the budget, the price range of the area, the nearest other bedroom count, and the `narrowBy` areas, bedrooms and statuses) and from `list_localities`. A widened search's homes count only where their cards are, never as stock of the area asked. The searches themselves are kept too (what was asked, and how many matched). Area and city names are cleaned as third-party text. The facts go out with the loop's `done` event as `listed`; they are never sent to the model of the answer.
- **The button call gets a third text, "What is listed"** (`listedText`), beside the customer's message and the answer, when a search ran. Its system text says that a suggestion naming an area or a kind takes it only from What is listed, even when the answer mentions others, and that when nothing listed fits it names none and asks about the budget, the bedrooms, a shown home, an EMI or what matters most instead. It also asks for warm, natural wording. The earlier rules stay: no done-words, no links or contacts, no superlatives, and `___` for a value the customer gives.
- **A fact check in `checkSuggestions`, like the number check** (`namesOnlyListed`). When a search ran, a suggestion is dropped if it names a place or a kind that is not listed: each place it names must have a listing of a kind it names (any kind when it names none), and each kind it names must be listed in a place it names (anywhere when it names none). A place is named when a Tamil Nadu district, a city zone or one of its areas, or a place the searches named or listed appears as whole words, in any letter case (a longer name wins: "Anna Nagar East", not "Anna Nagar"; a direction alone such as "south" is not a place). A zone holds the listed areas inside it. A kind is named by its own words and its builders' words, as ADR-246 matches them: flat or apartment; plot, land or vacant land; villa; house; office, co-working or commercial. A suggestion that names no place and no kind (a question, an EMI, a detail of a home) is not affected, and when no search ran every suggestion is checked as before. What is listed also counts as a source for the existing word and number check, so a button may name a listed area the answer did not.
- **No migration, no new visitor-facing words, no change to the main prompt or the tool list** (so no prompt-size ceiling moves). The main answer can still name areas from memory: FACTS_SECTION's "suggest widening the search" line changes in step 2, which also adds real nearby areas.

Consequences: a suggestion about a kind that this message found none of is dropped even when it is a general question ("what should I check before buying a plot?" after plots found none); the prompt steers the model to other questions first. A project's kind is taken from the kinds asked, so a search for apartments or villas lists its projects under both.

Tests: `UT-ai-listed-stock`, `UT-ai-suggested-replies` (only what is listed, the third text), `UT-ai-listed-buttons` (the facts reach the call through the endpoint), `UT-ai-eval-reply-buttons` (plots in Nungambakkam over the eval world: no button for an area without plots, for a guest and for a signed-in customer), `UT-ai-endpoint-deps` (the real deps pass the text on).

## Amendment, 13 Dec 2026: nearby areas and other kinds, and a question is not a search

AI first-time buyer plan, step 2 (ADR-216 amendment of the same day).

- **The collector takes the new facts.** A search that found nothing gives `nearbyAreas` (each an area with the asked kinds found there and a count) and `otherKinds` (each a kind with its count in the area asked); both become entries of What is listed, so a button may offer them and the fact check accepts them with no further change. The other kinds count in the area asked even when the search was widened. A widened search's "Searched" line now says 0 matched: its homes are around the area, not in it.
- **The kind check applies only to a suggestion that asks for listings or names a place** (`asksForListings`). A general question that names a kind but no place, starts like a question or ends with a question mark, and has none of the listing words (show, find, search, list, available, any, see, look, browse, options, do you have, is there, are there, under, below, within, budget, lakh, crore, BHK and the like) is kept: "What should I check before buying a plot?" after plots found none. Anything else that names a kind is still checked, so a bare "Plots under ___" or "Any plots under 40 lakh?" is dropped when no plot is listed. This replaces the consequence noted in the amendment above.

Tests: `UT-ai-listed-stock` (nearby areas and other kinds as entries, a widened search's other kinds, the general question kept and the listing ask dropped), `UT-ai-eval-reply-buttons` (a guest's buttons may now offer the nearby areas with plots, never one without).
