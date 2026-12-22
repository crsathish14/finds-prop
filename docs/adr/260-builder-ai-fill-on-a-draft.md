# ADR-260 · AI fill-in on a draft that already has answers, and neutral "Check this" words

- Status: Accepted for build on dev (a small follow-up to ADR-257, 258 and 259, asked for by the owner on 23 Dec 2026). `FLAG_BUILDER_AI` stays off until the owner turns it on. The new words are drafts until the owner approves them.
- Date: 2026-12-23
- Related: ADR-257 (fill-in from text), ADR-258 (from a PDF), ADR-259 (chat), ADR-256 (the stepped flow), `docs/builder-posting-plan.md` section 4
- Class: C1 (inside the existing patterns; no migration, no new action, no new model call path)

## Context

The AI fill-in was offered only on the start screen of a new project. The plan says it is also reachable later from a "Fill from text or brochure" link on step 1 of a draft, so a builder who started by hand can still use it, and that it fills only boxes that are empty. The "Check this" notice also said "Filled from your text" after a brochure or a chat fill.

## Decision

1. **A link on step 1 of a draft.** With `FLAG_BUILDER_AI` on, step 1 of a draft (builder and admin) shows "Fill from text or brochure". It opens a panel with the same two options as the start screen (paste, brochure; the brochure only when its action and the person's temporary folder are given). It calls the same server actions, so the same checks, the same 10-a-day limit, the same usage rows and the same temporary-upload rules apply. Nothing new is saved by the panel itself.
2. **Only empty boxes take the answer.** `mergeFillIntoDraft` (`ai-fill-merge.ts`, pure) puts the answer into a box only when it has none: an empty text, an empty list, or the RERA status still at its starting "not applicable" with no reason given. A box with an answer is never changed, even when the AI disagrees; the page says how many answers it left alone. A RERA number is added only to a project whose status is "registered". The form's own rules still run; if a new kind-of-project box would clear an answer the builder gave, the kind boxes are left out. The AI never asks "replace?": there is no way to overwrite.
3. **The same marks.** Every box that was filled is marked "Check this" until it is changed or its step is passed; the steps that got new answers are added to the steps still to be saved, so Back, Save and exit and Send keep them.
4. **Not offered on a project that was sent.** A sent, live or rejected project holds its changes until one save and sends it back for approval; a fill-in there is a separate decision. The link is on drafts only.
5. **The chat is not offered on a draft.** It would have to sit inside the wizard, which is still the owner's open decision (ADR-259, item 7).
6. **Neutral words.** The "Check this" notice and the review heading no longer name a source: "We filled these from what you gave us: ..." and "Filled from what you gave us and not checked yet". They fit pasted text, a brochure and the chat alike.
7. **One shared runner.** `ai-fill-runner.client.tsx` holds the fill call, its notices and the temporary upload for both the start screen and the draft panel, so the two cannot drift apart.

## Consequences

- New: `ai-fill-merge.ts`, `ai-fill-runner.client.tsx`, `project-fill-panel.client.tsx`; `ProjectWizard` takes an optional `aiFill` prop; the two edit pages pass it when the flag is on. No migration, no new action, no new model path. With the flag off nothing changes.
- New words (English only) under `builderPortal.postProject.ai.draft`, and the three changed words under `ai.check`, are listed in the pull request for approval.
- Not verified here: a real model call, and the screens in a browser (owner rule: pictures from CI only).
