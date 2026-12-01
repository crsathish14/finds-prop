# ADR-223 · Model capacity: fewer code rules for a stronger model

- Status: Accepted. Owner decision in chat on 29 Nov 2026 (`HOMES_AND_PROJECTS_PLAN.md`, outside the repo, whole plan approved).
- Date: 2026-11-29
- Amends: ADR-175 (reply buttons), ADR-204 (when an enquiry is offered), the card rule of ADR-128 section 4.1 (automatic cards)
- Class: C1 (prompt, endpoint and config). One new optional server setting, no migration, no dependency.

## Context

Many rules in the chat exist because the cheap model (`gpt-6-luna`) failed at a step when it was trusted with it: it forgot card markers, wrote unreliable buttons, and asked too much or too little. The owner wants to try a stronger model (`gpt-6.2-sol`) and, with it, leave more decisions to the AI. The rules that protect money, fairness, the law and the customer stay code at every capacity.

## Decision

1. **A setting, `AI_MODEL_CAPACITY`**: `weak` (a Luna-kind model, also when unset), `moderate` (a Sol-kind model) or `high` (an Astra-kind model). `high` behaves as `moderate` until a test shows it needs more (`capacityMode` in `src/config/ai.ts`).
2. **What `moderate` changes:**
   - **Prompt:** `LANGUAGE_SECTION`, `CONVERSATION_SECTION` and `CARDS_SECTION` are swapped for three short sections of principles (`MODERATE_*` in `prompts/sections.ts`). The AI judges when to ask, when to narrow and when the customer is ready for an enquiry or a visit, still once per record and never picking a visit day. Every other section stays word for word.
   - **Buttons:** the AI's suggestion call asks for up to four and no fixed button is shown beside them; with none, the fixed buttons show as before.
   - **Cards:** when the answer points to at least one home or project with a marker, only those get cards; when it points to none, every record still gets one (`drawsEveryCard` in `endpoint/turn.ts`).
3. **What stays code at every capacity:** prices, counts, rates and EMI; the ranking and the paid-first order; the limits; sign-in; the output checks (made-up claims, superlatives, ids, contacts, prompt copying); the confirm card before anything is sent; no message text stored.
4. **Measuring:** the usage row's prompt version carries the capacity (`2026-11-29.4-moderate`), so the admin can compare weak and moderate on the same model without a new column.
5. **Not in this step:** several tool calls at once (`parallel_tool_calls`) stay off until the adapter's real-key conformance run passes (runbook section 6). The plan also named buttons "in the same answer"; they come from the same small extra call as ADR-175's amendment, which gives the customer the same result with one tested path.

## Consequences

- Unset, nothing changes. The owner switches by setting `AI_MODEL_CAPACITY` (and `AI_MODEL`) in Vercel dev and redeploying.
- A moderate prompt is shorter than the weak one, so the prompt size ceiling still holds.
- If a moderate model misbehaves, setting the capacity back to `weak` (or unsetting it) brings back every rule.

## Tests

`UT-ai-model-capacity`: unset and high map to weak and moderate; the version suffix; the weak prompt unchanged; only the three sections swapped; the safety sections kept; moderate shorter; four suggestions and no fixed button; fixed buttons when none; cards only for the pointed records, and all when none is pointed.
