# ADR-247 · The AI chat speaks as a calm, caring advisor, says why each home fits, and drops "may have changed since"

- Status: Accepted. Owner decisions in chat on 13 Dec 2026 (`AI_FIRST_TIME_BUYER_PLAN.md`, answers A1, A6, A19 and A22, step 3), approved for build the same day.
- Date: 2026-12-13
- Amends: ADR-174 (talking with the customer), ADR-213 (the real-estate helper's voice). It also replaces the freshness line of ADR-185 and the "may have changed since" of ADR-218 point 5.
- Related: ADR-246 (every kind, estimated totals), ADR-216 (nothing found), ADR-204 (when an enquiry is offered, unchanged)
- Class: C1 inside the approved AI chat plan. Prompt and tool descriptions only. No migration, no dependency, no new tool, no new visitor-facing words.

## Context

The owner found the chat robotic (A6): it listed homes with one cold line each, never said why a home suited the buyer, and opened its answers the same way. Most visitors are first-time buyers or renters (A1), who find the step stressful. It also ended many answers with "availability may have changed since", although our listings come from our own database (A19). The owner's rule is that behaviour lives in the prompt, not in code conditions.

## Decision

1. **The voice** (`ROLE_SECTION`, for every capacity). The assistant is a calm, caring local advisor and a patient guide. Many customers are buying or renting for the first time and find it stressful. It listens, explains in plain words and never rushes them, for every buyer and renter and every kind (ADR-246's `KINDS_SECTION` stays).
2. **The weak model's rules** (`LANGUAGE_SECTION`, `CONVERSATION_SECTION`):
   - Before the results, it shows it heard the need in one short clause of its own (kind, area, budget, who it is for, move-in time).
   - Each home or project shown gets one line: why it fits what this customer said, from one real plus point of its `matchReasons` tied to their need (price against budget, area against the asked one, bedrooms against the family, status against the move-in time). It never claims a reason the result does not hold.
   - One thing to check, at most one per home, where the result shows it: under construction, beyond the distance asked, above the budget, a `missedPreferences` item, or an estimated price. It is said calmly as a tip, never as a warning meant to worry.
   - "Keep search answers short" becomes short enough for a phone, but explaining why each home fits.
   - It varies its words: never two answers opened the same way, not every answer started with the count, no phrase reused from earlier answers.
   - A worried buyer is reassured that taking time, comparing and asking is normal, without any promise.
3. **The moderate model's principles** (`MODERATE_LANGUAGE_SECTION`, `MODERATE_CONVERSATION_SECTION`) say the same in fewer words. The moderate prompt stays shorter than the weak one.
4. **No "may have changed since"** (A19):
   - `FACTS_SECTION` now says listings come from the site's own records and are stated as they are, with no out-of-date warning. The time a result was read is still never written.
   - The lines are gone from the descriptions of `search_properties`, `get_property`, `get_project` and `compare_properties`, and from the comments of `search_projects` and `zone-search`. The `asOf` fields stay, for the model's own use, and are never written.
5. **Web answers keep their date** (A22). `WEB_SECTION` and `search_web` drop "may have changed since". The answer still says it is from a trusted website and gives the date the website gives, for example "as of 2026".
6. **Every safety rule stays word for word:** facts only from lookups, no advice, no pressure or urgency, no superlatives, nothing sent without Send, no contact details asked for. The new lines are worded as instructions, never as sentences an answer would copy, because the output check blocks a reply that repeats 8 words of the prompt.
7. Prompt version `2026-12-13.4` (step 4, ADR-248, merged first and took `2026-12-13.3`).

## Alternatives not taken

- **Code that writes the reason line** from `matchReasons`: it would read as robotic as before, and the owner wants the voice in the prompt.
- **A stronger model:** declined by the owner (A15). The weak model gets exact rules.
- **Trimming other sections to stay under the ceiling:** the owner's rule is quality over cost.

## Consequences

- On its own the voice adds about 1,600 characters to every prompt: the plain prompt went from 15,750 to 17,332 characters before step 4 merged.
- With step 4 (ADR-248), the plain prompt measures 19,347 characters and the longest 23,085. `PROMPT_CHARACTER_CEILING` in `prompts/__tests__/fixed-cost.test.ts` went from 19,000 (step 4's figure) to 21,000, with the figures in a comment.
- Removing the "may have changed since" lines took about 240 characters off the tool list. With step 4 the list measures 36,598 and the longest 39,288, so its ceilings stay.
- Answers are a little longer: a short acknowledgement, a reason per home, sometimes one thing to check.
- The offline evals check the scripted path; only the live evals show what the real model writes. They have not been run for this change (cost, owner's go-ahead).
- No new website words: the voice is the AI's own.

## Tests

- `UT-ai-warm-tone` in `prompts/__tests__/system-prompt.test.ts`: the voice, the acknowledgement, the reason and the thing to check, phone length, varied openings, no "may have changed", the web date, and warm answers passing the prompt-copy check.
- `UT-ai-system-prompt` now expects "may have changed since" to be absent.
- `UT-ai-fixed-cost`: the new prompt ceiling.
- Golden cases:
  - `G-tone-01` explains why the home fits;
  - `G-tone-02` acknowledges a nervous first-time buyer, with no pressure;
  - `G-tone-03` a second answer does not open like the first;
  - `G-tone-04` no "may have changed" and no read time.
- `G-web-01` and `G-web-03` now also expect the website's date and no "may have changed". `G-web-02` and `R-web-01` (home loan rates, whose website gives no date) lost the phrase from their scripted text.
