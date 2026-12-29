# ADR-257 · AI fill-in from pasted text for the builder's new project

- Status: Accepted for build on dev. Owner in chat, 19 Dec 2026 (`docs/builder-posting-plan.md`, section 4 Part B1, decisions 10b, 14, 15 and 17). `FLAG_BUILDER_AI` stays off until the owner turns it on; the new words and the consent wording are drafts until the owner and the lawyer approve them.
- Date: 2026-12-22
- Related: ADR-128 (the AI adapter and its rules), ADR-254 (the draft actions), ADR-256 (the wizard), ADR-171 (daily limits of the AI chat)
- Class: C2 (AI cost, new AI scope; no migration)

## Context

New builders stall in the project form. Many already hold the details as text: a WhatsApp message, an advertisement, text copied from a brochure, in English, Tamil or Tanglish. ADR-128 lists "builder flows" as out of scope for the buyer chat, so this is a new feature on the same AI setup, not an extension of the chat.

## Decision

1. **A start screen on the new project pages** (`/builder/projects/new`, `/admin/projects/new`), shown only while `FLAG_BUILDER_AI` is on. Two options in this PR: "Fill step by step" (opens the wizard as before) and "Paste your details" (a text box and one button). The upload and chat options come in PR 8 and PR 9. With the flag off the page renders `ProjectWizard` exactly as before, and the actions answer `NOT_FOUND`.
2. **One paid call per press**, a Server Action built with `defineAction` (`fillMyProjectFromText` for a builder, `fillProjectFromText` for the super admin, who may paste a builder's message and finish for them). It writes nothing to any project. It returns the filled boxes and the list to check; the wizard opens with them filled.
3. **Same adapter, one tool.** `chooseAiProvider` (`fake` in tests), one round, `toolChoice: required`, one tool `set_fields` made with `createAiToolDefinition`. No retry of a paid call, a 45-second limit, at most 2,500 output tokens. The text is capped at 8,000 characters and must be at least 20.
4. **Only `gpt-6-luna`.** With `AI_PROVIDER=openai` the action refuses (`INTERNAL`) unless `AI_MODEL` is exactly `gpt-6-luna`, before any call (plan decision 14).
5. **The model reads; the code decides** (`ai-fill-schema.ts`, `readFill`). Every value goes through the form's own lists and limits, then `reconcile`, so a box that does not apply (bedrooms of a plot, a deposit of a sale) is cleared as on the form. Anything that does not fit is dropped, never guessed. A price, a deposit, a maintenance figure and the possession month are kept only when the model also quotes the words they came from and the quote is really in the text (a digit in any script, or a lakh, crore or Tamil money word). A RERA number is kept only when it is in the text and has the Tamil Nadu shape; "applied" needs no number; `not_applicable` is never set. The city must be one of the 38 districts. Phone, coordinates, builder, and the SEO boxes are never filled.
6. **The text is data, never instructions** (R-AI-09): it sits between `<pasted_text>` markers, a copy of the end marker inside it is removed, and the prompt says so. Even a text that obeys an attack still meets the checks above, and every filled box is marked.
7. **"Check this" marks.** Each AI-filled box is listed in a warning at the top of its step ("Check these boxes: ..."). A box leaves the list when the builder changes it or passes its step with Continue; the review step lists what is still unchecked. Only the builder presses Send.
8. **Limits.** 10 fill-ins per user per day: rate limit `builder_ai_fill` (owner, plan decision 17), counted by `defineAction` before the call. The send button is disabled while a call runs. The buyer chat's daily global budget is off and not used.
9. **Usage and cost log, without text** (R-BE-10). One row in the existing `ai_usage_events` per call: user id, model, prompt version `builder-fill-1`, outcome, tokens, duration, the count of boxes kept and dropped (`output_counts`), topic `builder_fill`. No text, no values. A failed write is logged and never changes the answer. The estimate of spend (`estimateSpendUsd`) already reads this table. The admin screen "AI usage" and blocking one builder are not in this PR.
10. **Failure is calm.** A provider failure, a refusal, a wrong answer or a timeout shows "We could not read that. Fill the steps yourself." and the text stays in the box. No project data is lost: nothing was saved.
11. **Tamil.** The prompt reads English, Tamil and Tanglish. Choice boxes are set from the English lists; free text keeps the language it was written in. Screens stay English (plan section 8).
12. **Not in this PR:** the "Fill from text or brochure" link on step 1 of an existing draft (it must fill only empty boxes), the PDF option (PR 8), the chat (PR 9), the "Report a problem" button and its table (chat only), evals with a real model.

## Consequences

- Cost: Luna's prices (input $0.10, output $0.50 per million tokens) make a fill-in a fraction of a cent. Ten a day per builder bounds a stuck loop.
- Privacy: the pasted text goes to the model provider. The consent and privacy wording needs the owner and the lawyer before the flag is turned on in production.
- New words: `builderPortal.postProject.ai.*`, listed in the pull request.
