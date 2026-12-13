# ADR-248 · The AI chat works out what a home really costs, what a buyer can afford, and each home's pros and cons

- Status: Accepted. Owner decisions in chat on 13 Dec 2026 (`AI_FIRST_TIME_BUYER_PLAN.md`, answers A7, A9, A10, A21 and A22, step 4), approved for build the same day.
- Date: 2026-12-13
- Amends: the EMI rules of ADR-128 section 5.2 and of the system prompt's money section (a charge rate may now appear when a lookup of this message gave it)
- Related: ADR-218 (the web search of trusted websites), ADR-143 (the Blog and FAQ tools), ADR-128 section 6.4.2 (the evidence of a turn and the number check), ADR-246 (the per-sq-ft estimate, whose low end the total may start from)
- Class: C1 inside the approved AI chat plan. No migration, no dependency, no new tool, no new visitor-facing words.

## Context

A first-time buyer's three big questions are what a home really costs, whether they can afford it, and how the homes they like compare. The chat could do an EMI and turn a monthly budget into a price, but:

- it had no sum for the price plus stamp duty, registration, GST and the listing's fixed amounts;
- the prompt forbade any registration charge or tax rate as today's figure, even one a trusted website had just given;
- it never asked about pay, and had no rule for turning pay into a monthly budget;
- it compared homes only by their figures.

The owner wants the rates from the web search, not an admin table (A9); income may be asked, steered by the prompt (A10); the example share "many banks keep all EMIs under about half of take-home pay", labelled as an example (A21); web answers with the date the website shows (A22); and pros and cons that never name a winner.

## Decision

1. **A third mode of `calculate_emi`, `total_cost`.** It takes the price (the price shown, or the low end of an ADR-246 estimate), a list of percentage charges (a name and a percent, at most 6, each above 0 and at most 30) and a list of fixed amounts (a name and whole rupees, at most 6). Every field stays required and null when not given (ADR-128 section 4.4 rule 1); the two lists are null in the other modes, and every loan field is null in this one. It returns each line in rupees, rounded line by line, the charges together and the total, every amount written by `src/lib/format.ts`. It names no home and reads nothing.
2. **The fact check of a rate** (`guards/rate-evidence.ts`). A percentage is worked into the total only when a result of an earlier round of the same customer message wrote that rate as a percentage ("7%", "7 per cent", "7 percent"), and only a result of `search_web`, `search_content` or `get_content_item`. A listing's own text never backs a rate. The agent loop passes those results to the tools as `ToolContext.earlierOutputs` (tool name and the text the model received). Any other rate comes back in `refused` with the reason `no_lookup_gave_this_rate`, and is left out of the total, so the model says it has no current figure. A guest has no web search, so every rate a guest's sum gives is refused unless an article or a question of the site states it.
3. **Prompt (version 2026-12-13.3).**
   - `EMI_SECTION`: a rate may appear as today's figure when a lookup of this message gave it, named with the date the website shows; the interest rate of an EMI stays the customer's own or the example one. For what a home really costs, the model looks up today's Tamil Nadu stamp duty and registration (with GST for an under-construction home) first, runs the sum with those rates and only the listing's fixed amounts, explains each line, and says the charges are on the price shown while the government uses its guideline value when that is higher. Without the web search it explains the lines in general words, with no rates, and tells a guest that signing in lets it look up today's figures.
   - `EMI_SECTION`, can I afford it: when it helps and the buyer seems open, the model asks gently, one thing per message, for take-home pay, existing EMIs and savings for the down payment. Half of the take-home pay is the example limit for all EMIs, said to be an example like the example interest rate; existing EMIs come off, the affordability sum runs, and the model says which shown homes fit. The pay is used only in that sum: never in a search, an enquiry, a site visit, a saved search or anything kept.
   - `ADVICE_SECTION`, pros and cons: for the 2 or 3 homes or projects the buyer picked, each one's good points and things to check, measured against what the buyer said; never which to buy, which is better or which the assistant would choose; end by asking what matters most. "Do not tell the customer what to buy" stays.
   - `WEB_SECTION`: one search covers today's stamp duty and registration (and GST), each rate given with the date the website shows.
4. **Message text is still never logged**, and the pay is never stored: the signed state keeps search filters only, and the sum's input is not kept.

## Consequences

- The prompt grew by about 2,000 characters. `PROMPT_CHARACTER_CEILING` in `prompts/__tests__/fixed-cost.test.ts` was raised from 17,000 to 19,000 with the measured figures (owner: quality over cost). The tool list grew by about 1,470 characters and stays under its ceilings.
- A same-round call cannot see the web result it waits for, so the model must search first and sum in a later round; the prompt says so and a refused line says why.
- A rate written in words only ("seven per cent") is not read, and is refused. The trusted websites write figures.
- The eval cases gained `tools.privateFigures`: amounts the customer told about themselves that no tool input may hold, except the EMI sum's.
- Tests: `UT-ai-tool-total-cost`, `UT-ai-rate-evidence`, `UT-ai-eval-total-cost` (G-cost-01..06, R-cost-01), and a new `UT-ai-eval-score` case.
