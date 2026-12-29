# Builder posting: stepped flow with drafts, AI fill-in, admin help

Status: plan with the owner's decisions recorded, 19 Dec 2026. Nothing is built; PR 1 waits for the owner's go-ahead. Class C2 (schema, auth-adjacent, AI cost, new UX). Waits for owner approval of the plan and of every new word.

## 1. The problem

New builders get stuck in the project form at `/builder/projects/new`. Why (from reading the form, not from watching builders):

1. One long page with six sections and no "step 2 of 5". The builder cannot see how long the job is.
2. Basics boxes appear and disappear as answers change (project type, property type, offer type). Changed answers silently clear values.
3. Builder-unfriendly terms: "Starting price" plus "Price type", minimum and maximum area, slug, meta description.
4. RERA is a hard wall: strict number pattern, or a public reason. No way for "applied, not yet issued".
5. Every problem is shown only after Save.
6. Pictures are locked until the first Save, and that Save puts the project in Pending, so a half-finished project looks submitted.
7. The approval warning sits on top of every form and makes builders afraid to save.
8. No guide for a first-time builder.

The owner has decided: **build the whole stepped flow with drafts** (not a smaller first step). Two more ideas to plan: AI that gets the details from the builder, and admin reaching the builder side as a worst-case fallback.

## 2. What exists today (checked in code)

- `projects.moderation` already allows `draft`, `pending`, `approved`, `rejected` (migration 20261101140100). The builder insert trigger forces `pending` (`projects.initial_values`), so a builder cannot make a draft today. The builder list already has a Draft tab.
- A "required fields" guard `guard_project_form` applies to portal writers (system exempt). A draft needs it relaxed.
- The seller listing wizard exists: `WizardShell`, `WizardFooter`, draft on first Continue, `listing_submit` RPC, cap on open drafts, Your drafts list. The pattern and shell can be reused.
- Admin can already create and edit a project for any builder at `/admin/projects/new` and `/admin/projects/[id]` (builder box, no re-approval).
- Admin has no way into a builder's own pages (units, leads, profile) and nothing like "act as builder" exists (searched: no impersonation).
- The buyer AI chat has a tool registry, guards, evals, a propose-then-confirm card pattern, a daily budget and rate limits. There is no AI on the builder side. `ai-assistant` only stores the credit figure.

## 3. Part A: the stepped flow with drafts

### Steps (one question group per screen)

1. **What are you building?** Project type, property type (cards, not dropdowns), sale or rent, plot status or villa type if they apply.
2. **Where?** Name, city, locality, address, map pin (existing place picker).
3. **Price and size.** One price with a live line "Buyers will see: ...", price type in short words with the long explanation as help, BHK, area range, towers and floors (only where they apply).
4. **Status and registration.** New launch / under construction / ready; possession month; RERA number or reason, with help.
5. **Photos and details.** Pictures, floor plans, brochure, description, amenities.
6. **Review and send.** Plain summary, per-step "fix this" links, then Send for approval. The approval warning appears here once.

SEO fields (page title, slug, meta description) leave the builder flow; they are generated from the name and city. Admin keeps them.

### Behaviour

- A draft is created on the first Continue (the media folder needs the project id, which also removes the "save first" lock on pictures).
- Every Continue saves the step. Leaving and coming back returns to the last step. URL: `/builder/projects/new` then `/builder/projects/[id]/post` (name to be decided).
- Each step checks its own boxes when the builder leaves a box and when they press Continue. Only Send for approval checks everything.
- Changing an earlier answer that would clear later boxes asks first ("this removes the BHK you entered").
- Drafts are never public, never in the admin approval queue. Admin can see them.
- A builder can delete a draft. Cap on open drafts and a stale-draft rule are decided (section 11).
- Editing an existing project uses the same steps (decision 8). A builder opens any step from a step list; saving an approved project's change still sends it back to Pending, as today. Admin gets one extra "Admin" step.

### Database (C2, own PR)

- Let a builder insert and update `draft` projects. Keep `published` false, no moderation fields from the client.
- Relax `guard_project_form` for `draft` rows only. Full checks run when a draft becomes `pending`.
- New RPC `submit_project(project_id)`, invoker or definer as the existing pattern requires, that moves draft to pending only when every required field is complete (same idea as `listing_submit`). Never take status from client input.
- A rejected project can be edited and re-sent (existing behaviour must keep working).
- pgTAP tests for each rule; rollback file; ADR.

### Server (C1 after the migration)

- Zod schemas: one lenient per-step save schema, one strict submit schema built from the same pieces (R-BE-05).
- Actions with `defineAction`: createDraft, saveDraftStep, deleteDraft, submitProject. Rate limit and idempotency key on create.
- Reuse `rules.ts` and `form.ts` so the wizard and the old form cannot disagree.

### UI (C1, needs approved words and CI pictures)

- Reuse `WizardShell`, `WizardFooter`, choice cards, next-box from the listing wizard; add only what is missing to the Design Lab first.
- Words in `en.json` only; every new word goes to the owner for approval. Tamil: see decision 7.
- Pictures come from CI only (no local UI checks).

## 4. Part B: AI that gets the details from the builder

Principle: the AI fills the draft, the builder checks and confirms every field, and only the builder presses Send. The AI never submits, never approves, never publishes.

### Phases

- **B1: fill from pasted text (first).** The builder pastes text (a WhatsApp message, an ad, text copied from a brochure), in English or Tamil. The AI returns the same fields the steps ask for. The wizard opens with these filled and marked "Check this". Easiest and the most value: builders already have this material.
- **B1b: fill from a PDF (later, own PR).** Same result, the input is the brochure PDF. How it works is in "PDF input" below.
- **B2: ask questions.** A short chat on step 1 or on a step: the AI asks one question at a time, in simple words (and Tamil if approved), and fills the draft as the builder answers. Built on B1's field output; the flow is in "Chat flow (B2)" below.
- **B3 (later, only if wanted):** voice input; reading pictures of the brochure.

### Where each AI option appears

One start screen, shown at `/builder/projects/new` before step 1 (a builder who prefers the steps taps the first option and never sees AI):

1. **Fill step by step:** goes to step 1.
2. **Paste your details** (PR 7): a big text box and a button "Fill from your text".
3. **Upload your brochure** (PR 8): the same screen gains an upload button beside the text box; the PDF goes through the temporary upload and the same fill-in. Result and "Check this" marks are identical to the pasted text.
4. **Tell us in chat** (PR 9): opens the chat panel over the steps.

Options 2 to 4 show only while `FLAG_BUILDER_AI` is on. The start screen is also reachable later from a "Fill from text or brochure" link on step 1 of a draft, so a builder who started by hand can still use it; it fills only boxes that are empty, never overwriting what the builder typed.

### Chat flow (B2)

The builder chooses chat at the start: step 1 offers "Fill step by step" or "Tell us about your project". Chat is a helper over the same draft, not a separate way of posting; the steps stay the source of truth, and the builder can switch between chat and steps at any time.

**Who decides what**

- The rules decide what to ask. `rules.ts` and `projectProblems` already know which boxes apply and which are missing. The server works out the next missing box in step order; the model only turns it into a short, friendly question (English or Tamil) and reads the builder's answer.
- The model never decides what is required, never saves, never submits.

**One turn**

1. The builder types (or taps a choice button) in the chat panel. On mobile the panel is a full-screen sheet with a "Back to steps" button.
2. The browser sends the message to our server with the current form values.
3. The server asks the model: the conversation, the current values, the next missing box, and one tool `set_fields` whose inputs mirror the form.
4. The model answers with a short reply and, when it understood something, a `set_fields` call. It may fill several boxes from one long answer ("3 BHK apartments in Perungudi, from 85 lakhs, possession March 2027").
5. The server validates the values with the same schema and drops anything invalid or not clearly stated. It sends the reply and the accepted values back.
6. The chat shows a small "What I understood" card with the values and a "Check this" mark. The builder can fix a value by saying so ("no, 4 BHK") or by editing the box in the steps. Both change the same state.
7. Choice boxes (project type, property type, price type, status) appear as buttons under the question, so the builder taps instead of typing.

**When the draft is saved**

- Values are held in the browser until the first two things are confirmed (project type and name). Then the draft is created (it needs an id), and each confirmed box is saved through the normal save action. The 2-open-draft rule applies from that moment.
- RERA: the model asks "Is there a RERA number, or have you applied?" and fills `registered`, `applied` or `not applicable`. It writes a number only if the builder typed one that matches the pattern.
- Photos, floor plans and the brochure cannot be done in chat. The chat says "Add your photos here" with a button to step 5, then comes back.
- When every required box is present the chat says "This looks complete" with a button to the review step. Send for approval is always the builder pressing the button there, never a chat message.

**Limits and failure**

- A turn cap per chat (say 30 model calls) and the per-builder daily count; the chat says so calmly and the builder carries on in the steps.
- If the model fails or is slow: "I could not answer. You can carry on in the steps." Nothing is lost; the values are the draft.
- History (owner decision, 19 Dec 2026): usage numbers are stored for every turn (time, builder id, model, tokens, cost, duration, outcome, boxes accepted or dropped), never the text. The text of a conversation is saved **only when the builder presses "Report a problem"**, so the team can read what went wrong:
  - the builder is told, at the button, what will be saved and for how long; nothing is saved without the press;
  - phone numbers and email addresses are masked before saving; the saved copy holds the messages, the AI's replies and the values it filled, nothing else;
  - only the super admin can read it, on an admin screen "AI problems" with a note field and a Resolved button;
  - it is deleted by a scheduled job after 30 days , or at once if the builder asks (30 days is decided);
  - a new table (RLS, no client access) in the C2 migration of the AI step, with pgTAP; the consent and privacy-policy wording needs the owner and the lawyer.
- Built on B1's `set_fields`; the buyer chat's confirm-card and reply-button pieces are reused where they fit. The buyer chat's tools are reads; these are proposals, so they need their own tests and evals (Tamil and English, wrong answers, builder changes mind, off-topic questions).

### Limits, loop tracking and what admin sees

Proposed numbers (owner to confirm): 30 model calls per chat, 10 AI uses per builder per day. These limit how many calls happen, not how many rupees are spent (the owner set no spend cap). Per message, copy the buyer chat's limits (5 rounds, 6 tool calls: `src/config/ai.ts`).

If a real bug causes a loop:

1. **Stop early (server side).** The limits above are checked on the server before every paid call. The send button is disabled while a call runs; the same message sent twice counts once (idempotency key). No automatic retry of a paid call.
2. **See it.** Every AI call writes a usage record: builder id, time, tokens, cost, request id, stop reason, and the order of events (model called, `set_fields` returned, N values dropped by validation). No message text (R-BE-10). An alert fires when a builder passes a threshold (for example more than 30 calls in an hour, or a daily cost figure the owner sets). Owner to say where the alert goes: email or admin screen only.
3. **Switch it off.** `FLAG_BUILDER_AI` off in Vercel stops the whole feature; the steps keep working. Admin can also block AI for one builder.
4. **Fix it.** Find the conversation by request id, replay the same sequence with the fake AI provider, fix the cause, add a test that names it.

Admin screen "AI usage": builders with the most calls today, cost, and the stop reason of each bad ending (turn cap, daily count, timeout, provider error kind from `src/server/ai/errors.ts`, same tool repeated), with a plain line such as "hit the daily limit at 11:40 after 10 identical calls". Admin sees symptoms; a developer finds the cause from the request id and the event order. Message text is kept off by default; it could be turned on for one builder for a few days with that builder's consent, only if the event order is not enough. Open: stop reason only, or the full event order on the admin screen too. Open: whether error tracking (Sentry, S8-T07) was ever set up; check when B1 starts.

### Guardrails

- Output is validated by the same Zod schema as the form. Anything that does not fit is dropped, not guessed.
- RERA number, price and possession date are filled only when the text actually contains them; each shows "from your text" and must be confirmed. The AI never invents a RERA number.
- Text the builder pastes and PDF contents are untrusted data, never instructions (R-AI-09). No personal data in logs (R-BE-10).
- Cost: a per-builder daily limit and the existing daily budget; every call is metered. Spending settings need owner approval (C2). No retry of a paid call.
- Failure is calm: "We could not read that. Fill the steps yourself." The wizard works fully without the AI.
- Evals: golden cases for brochures with a RERA number, without one, mixed units, rent, plots.
- Behind a flag (`FLAG_BUILDER_AI`, default off) until the owner turns it on.

### PDF input (planned for later)

Correction of 19 Dec 2026: this section first said "Claude". The app does not use Claude. It uses OpenAI through its own adapter (`src/server/ai/openai.ts`, `AI_PROVIDER` is `fake` or `openai`; `gemini` is a listed name but not built and throws). The steps below describe the general way a model reads a PDF; the details must be checked against OpenAI's documents when B1b starts.

1. The builder uploads the brochure (same type and size checks as the brochure box, 10 MB).
2. Our server sends it to the model as a file next to the instructions. OpenAI's models can take a PDF as a file input and read both its text and its page pictures (I believe; to verify), so tables, price lists and scanned pages can work. The current adapter only sends text and tools, so it must be extended to send a file. That is a change to `src/server/ai` (C2).
3. The model returns the same structured fields as the text input (a tool call or a structured answer). They are validated by the same schema and shown as "Check this".
4. Cost: a PDF is charged for its text plus, usually, a picture of each page, so a 20-page brochure costs many times more than pasted text. I will measure it with a real brochure before B1b is switched on. With no spend cap, a page cap (say 30) and a cost log protect against a surprise.
5. The file is read once and not stored by the AI step; the builder's brochure box keeps its own copy as today. Sending a builder's brochure to the AI provider is personal-data and consent wording: owner and lawyer approval needed. The privacy policy already names the provider.
6. The alternative is to extract the text ourselves with a PDF library. That is a new dependency (approval needed), fails on scanned brochures, and reads tables badly. Not recommended.

**Model check before PR 8.** The only model allowed is `gpt-6-luna`. I do not yet know whether it accepts a PDF as a file or page images. PR 8 starts by checking OpenAI's model page. If Luna cannot read files, the choices are: render the pages to images in our server if Luna reads images (a PDF-rendering library, owner approval), extract the text with a library (also a new dependency, weaker on scans), or ask the owner to allow a different model for this one feature. No other model is used without the owner's word. Cost is not the worry on Luna's prices: a 100,000-token PDF costs about one cent.

### Temporary upload for the PDF (needed for B1b)

A normal server call cannot carry a 10 MB file: Vercel limits the size of a request body to about 4.5 MB (from memory; to verify before building). So the PDF does not go through a server action. The flow is:

1. The browser uploads the PDF to a temporary storage folder, as the brochure box does today (a new bucket or folder; the builder can write only to their own path).
2. The browser tells our server the file's path. The server checks the path belongs to this builder, reads the file from storage and sends it to the model.
3. The server deletes the temporary file as soon as it has the answer, and a scheduled cleanup removes any file older than a day (a failed call or a closed tab leaves one behind).
4. The file is never public and is not linked to a project; the project's own brochure box is a separate upload, unchanged.

This needs a storage rule (a new bucket policy and a cleanup job), so it is a C2 change inside the B1b PR. Pasted text has no such problem, which is another reason it comes first.

### Provider and scope (checked)

- One AI setup: the existing adapter, the existing `AI_PROVIDER` and `AI_MODEL`, the portable tool-schema helper, the fake provider for tests, the daily budget and rate limits. Builder fill-in is a new feature on that setup, not a new provider.
- ADR-128 lists "builder, agent and admin flows" as out of scope for the buyer chat by owner decision. The builder fill-in is not the chat, but it needs its own ADR and the owner's approval of the new scope.
- The buyer chat's guards (never reveal the model, competitor and personal-data checks) do not apply as they are; the builder fill-in needs its own checks (schema validation, no invented RERA number, no personal data in logs).
- `FLAG_BUILDER_AI` (default off) is a new flag in `src/server/env.ts`.

## 5. Part C: admin as the worst-case fallback

Two different things were meant; they have very different risk.

**C1. Admin works on a builder's project (recommended).**

- Admin opens a builder's project (draft, pending or approved) in the same stepped flow, with a banner "You are editing for {builder}".
- Admin can start a new project for a builder: first screen is the builder picker, then the same steps.
- Admin and the builder see the same draft; either can continue.
- No session change: admin RLS already allows it. Every save records who did it (audit log from S7-T12; to be confirmed).
- Admin can paste a builder's WhatsApp message or brochure into the same AI fill-in (B1) and finish for them.
- Admin's finished project: goes to Pending or straight to Approved. Decision 4.
- Also useful: admin screens for the builder's units, leads and profile already exist; they stay.

**C2. True "log in as the builder" (not recommended).**

- It changes the session so every builder rule, RLS check (`current_builder_id()`), lead and private data runs as that builder.
- That is auth and session work (C2 plus a security review), it exposes the builder's leads and contacts, it makes the audit trail unclear ("did the builder do this?"), and abuse is easy.
- Only revisit if C1 proves not enough.

## 6. PR plan (each step in its own chat)

| #   | Class     | What                                                                                                                         | Notes                                                                         |
| --- | --------- | ---------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| 1   | C2        | Migration: builder drafts, relaxed guard for draft, `submit_project`, 2-draft cap, 3-month cleanup job, pgTAP, rollback, ADR | Needs approval; dev deploy after merge                                        |
| 2   | C2        | RERA third state `rera_status` (registered, applied, not applicable): expand migration, readers, public line                 | Own PR; wording approval; see section 7                                       |
| 3   | C1        | Server: schemas (step and submit), actions, tests, integration test                                                          | After 1 and 2 on dev                                                          |
| 4   | C1        | Design Lab: missing step components, boards                                                                                  | Pictures from CI; wording approval                                            |
| 5   | C1        | Pages and connected wizard for new and edit, Drafts tab, Admin step, e2e smoke; retire the long form                         | Includes admin working on a builder's project (banner, builder picker, audit) |
| 6   | (dropped) | Tamil screens: not wanted now; Tamil is only the AI chat's reply language, see section 8                                     | Reopen only if the owner later wants Tamil screens                            |
| 7   | C2        | AI fill-in from pasted text (B1) behind a flag: endpoint, prompt, guards, evals, cost log                                    | Owner approves cost settings                                                  |
| 8   | C2        | AI fill-in from a PDF (B1b)                                                                                                  | After B1 works; consent wording                                               |
| 9   | C2        | AI questions (B2)                                                                                                            | Only if wanted                                                                |

Order: 1 to 5 first (the wizard in English), then 7 (pasted text), then 8 (PDF), then 9 (chat). Step 6 is dropped and keeps its number so the other numbers stay. Steps 3 to 5 write every new word into `en.json` in short, simple sentences.

## 7. RERA "applied" in detail

Today: `rera_applicable` (true or false) and `rera_number` (only when applicable); a reason when not applicable, shown publicly. Calling "applied, pending" a case of "not applicable" would put a wrong public line on the page, so it needs its own state:

- New column `rera_status`: `registered` (number required, as today), `applied` (no number; an optional application date or note), `not_applicable` (reason required, as today).
- Expand then contract in two migrations (like the project-form change #295 to #298): backfill from `rera_applicable`, update readers (cards, page, structured data, AI tools, search filters), then drop the old column later.
- Public wording for "applied" (for example "RERA: applied, number awaited") needs owner approval.
- Admin gets a list "RERA applied, number missing" to chase.
- The AI never fills `registered` unless the text has a number that matches the pattern.

**Adding the number later skips re-approval (owner, 19 Dec 2026).** One transition only: an approved project that is `applied` becomes `registered` with a number that matches the pattern, and nothing else changes in the same save. It stays Approved and public.

- The database rule that sends a builder's edit back to Pending (trigger on `projects`) gets this one exception, with pgTAP tests: any other changed field, a number that fails the pattern, or any other state change still goes to Pending.
- Admin sees the project in a list "RERA number added, please check" (a timestamp column set by the transition) and can mark it checked, or send it back to Pending in one click.
- Risk to accept: a wrong or made-up number is public until admin checks it. The pattern check catches typos, not a fake number. The public page shows the number as the builder gave it; if you want a "not yet checked" mark on the public page until admin ticks it, say so (it needs approved wording).
- The edit page tells the builder, in plain words, that the number will be checked by the team.

## 8. Tamil: only in the AI answers

Owner, 19 Dec 2026: Tamil is wanted in the AI chat, not as Tamil screens. A builder who writes to the AI in Tamil gets Tamil back. This replaces my first reading ("Tamil in the builder flow" as Tamil screens), so the work to add a second site language is dropped.

Checked in the code:

- The buyer chat's prompt already tells the model to answer in the language of the customer's latest message: English, Tamil script, or Tanglish (Tamil in English letters). There is an eval that scores the answer's language (`evals/language.ts`).
- The builder fill-in and chat reuse that rule in their own prompt, with the evals extended to builder cases.

What this means:

- Screens, buttons, step names, errors and the "Check this" mark stay English (`en.json`). Nothing else about the site changes, and there is no `ta.json`, no language switch and no sitemap change.
- The AI reads pasted text in English, Tamil or Tanglish, and fills the boxes. Values that are words in the form (project type, price type) are set from the allowed English options; the builder's own free text (description, amenities, nearby places) stays in the language they wrote, since that text is what buyers read.
- In the chat the AI's questions and replies are in the builder's language. Fixed messages the site shows (errors, "Report a problem", limits) stay English.
- Evals for B1 and B2 include Tamil, Tanglish and mixed text, and a case where Tamil digits or lakh and crore words appear.
- Risk: a builder may write a price in words ("எண்பது லட்சம்"). The model reads it, the schema validates the number, and the "Check this" mark shows it as a figure so the builder can see what was understood.
- If the owner later wants Tamil screens, the playbook `add-a-language` applies: a `ta.json`, a UX addendum, a native reader, and a decision on public pages.

## 9. Names (suggestion)

- Route: `/builder/projects/new` starts a project (step 1). After the first Continue the address becomes `/builder/projects/{id}?step=type` and the same address, with another step, is the edit page. The step is in the URL so Back, refresh and links work.
- Step keys and titles: `type` "What you are building", `place` "Where it is", `price` "Price and size", `status` "Status and RERA", `media` "Photos and details", `review` "Review and send"; admin only: `admin` "Admin".
- Buttons: "Add project" (existing list button), "Continue", "Save and exit", "Back", "Send for approval" (the only teal button), "Delete draft".
- List: the Draft tab becomes "Drafts" with a card "Continue where you stopped" and the days left.
- AI: "Fill from your text" with a box "Paste your project details here" and the mark "Check this" on each filled box.

All words need owner approval before they ship.

## 10. Measuring, because the cause is a guess

Count step reached, step abandoned, time to first submit, draft to submitted rate, and which box errors most. GA4 exists (ADR-230); its privacy paragraph is still waiting for the owner. Send no project text, only step names and counts.

## 11. Decisions

Answered by the owner on 19 Dec 2026:

1. **Required fields:** whatever is required today stays required. (SEO boxes are not asked of builders; the page address is made from the name.)
2. **RERA:** allow "applied, number pending". Needs a third state in the database, see section 7.
3. **Drafts:** at most 2 open drafts per builder (pending and approved projects do not count). A draft untouched for 3 months is deleted by a scheduled job, and its pictures go to the media sweep. The draft card shows how long is left.
4. **Admin-made projects:** go through Pending only, like a builder's.
5. **AI input:** text only for now. PDF is explained in section 4 and planned for later.
6. **AI budget:** no spend cap for now. I still recommend a small per-builder daily count (default 10 fill-ins) as protection against a stuck loop, and a cost log so the owner can see spending. Owner may say no.
7. **Tamil:** only in the AI chat and fill-in: Tamil in, Tamil out (section 8). No Tamil screens now.
8. **Editing existing projects:** moves to the steps now (builder and admin). The long single-page form is retired when this is done. Admin-only boxes (builder picker, enquiry form, price trends, page title, slug, meta description) become one extra "Admin" step that only admin sees.
9. **Names (my suggestion, owner to approve):** see section 9.

10. **AI message history:** usage numbers for every turn; message text only when the builder presses "Report a problem" (see "Chat flow (B2)", Limits and failure).

10b. **AI order (owner, 19 Dec 2026):** pasted-text fill-in first (PR 7), then PDF fill-in (PR 8), then the chat (PR 9). Each is behind `FLAG_BUILDER_AI` and needs its own approval before it is built.

11. **Adding a RERA number later:** skip re-approval (see section 7).

12. **Reported conversations are kept 30 days** (owner, 19 Dec 2026), then deleted by a scheduled job, or earlier if the builder asks.

Still open: nothing for the owner to decide before PR 1. Open for later: the optional "not yet checked" mark on a RERA number added after approval (section 7), and the consent and privacy wording, which the owner and the lawyer approve before the AI steps (PR 7 to 9).

### Answers before the build (owner, 19 Dec 2026)

13. **Admin edits:** a new project made by admin for a builder goes to Pending; admin edits of an already approved project stay approved, as today.
14. **Money for my testing:** at most **$1** in total, counted as an estimate from token counts and `AI_PRICES` (`estimateSpendUsd`; never a bill). I stop at $0.80 estimated and ask. **Only the model `gpt-6-luna`** is used for every call (price table of 27 Nov 2026: input $0.10, cached $0.01, output $0.50 per million tokens), including the live evals. The adapter takes the model from `AI_MODEL`; the builder AI calls must not pick another model.
15. **New words:** built on dev with my suggested words, full list to the owner for approval before production.
16. **Design pictures:** the owner views the CI pictures before they become baselines. This is the one step that waits for the owner.
17. **AI limits:** 10 pasted-text fill-ins per builder per day (one press is one call, not a chat); 30 model calls per chat.
18. **My own calls:** editing a non-draft project holds changes in the browser and saves once; drafts autosave per step; the old RERA column stays until production has the new one; photos stay optional.

## 12. Risks

- The wizard and the old form drift apart: both read `rules.ts` and `form.ts`.
- A draft table of half-done projects fills up: cap and stale rule.
- AI invents a figure that a builder confirms without reading: "Check this" marks, RERA never guessed, review step lists every AI-filled field.
- The change needs the owner's approval of the UX and words before any code, and every picture comes from CI.
