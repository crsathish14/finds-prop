# ADR-256 · The builder's connected project steps

- Status: Accepted. Owner in chat, 19 Dec 2026 (the plan is `docs/builder-posting-plan.md`, sections 3, 5 and 9, PR 5, decisions 3, 4, 8, 13 and 18). The new words are drafts until the owner approves them.
- Date: 2026-12-22
- Related: ADR-252 (drafts in the database), ADR-254 (the server side), ADR-255 (the step parts in the Design Lab), ADR-148 (project form rules)
- Class: C1 (screens from approved parts and existing actions; no migration, no new action)

## Context

ADR-254 gave the server its draft actions and ADR-255 gave the owner the step screens in the Design Lab. This pull request connects them on the builder's pages. The admin's pages keep the long form until the second half (PR 5b).

## Decision

1. **One wizard for new and for edit.** `/builder/projects/new` and `/builder/projects/{id}` render `ProjectWizard` (`features/project-editor`). The step is in the address (`?step=type`, `place`, `price`, `status`, `media`, `review`). It is changed with the browser's own history, so Back and Forward move between steps. The page passes the actions as props, as the long form did with `save`.
2. **A draft is made when step 2 is continued.** Steps 1 and 2 are held in the browser. Continue on the place step calls `createMyDraft` once, with one idempotency key for the attempt, and moves to `/builder/projects/{id}?step=price`. From then on Continue saves its step with `saveMyDraftStep`; Back does not save, the step is saved before the project is sent; "Save and exit" saves and goes to the list. When the draft limit is reached the page says so and keeps what was typed.
3. **A project that was sent keeps one save at the end** (plan decision 18). Edits are held in the browser and sent once with `updateMyProject`; the review says that a change sends the project back to Pending.
4. **Sending** calls `submitMyProject`. What is missing is listed on the review with "Fix this", which opens that step; Continue then returns to the review.
5. **Asking before clearing.** A change of project type, property type or offer type that would empty answers on later steps (BHK, area, towers and floors, deposit and maintenance, price type) asks first. The logic is `lostByChange` in `wizard-state.ts`, moved from the Design Lab demo.
6. **The Drafts tab.** Drafts are left out of All and its count. They show in a card above the list ("Continue where you stopped", days left, saved date) and under the tab Drafts, with Continue and Delete draft. A draft is deleted after a question, with `deleteMyDraft`.
7. **Drafts stay out of the Units page picker** (`readMyProjectOptions` leaves out `moderation = 'draft'`).
8. **Analytics** (names and counts only, never project text, through the existing consent-gated helper): `builder_project_step` (step, mode), `builder_project_step_problems` (step, count), `builder_project_draft_created`, `builder_project_send_blocked` (count), `builder_project_sent` (mode).
9. **Not built here:** errors are checked on Continue and cleared on change, not when a box is left (the parts have no blur event); the "check this" marks and the AI start screen belong to PR 7 to 9; the Admin step, the builder picker, the editing banner and the admin audit belong to PR 5b.

## Consequences

The builder posts and edits in steps and can leave and come back. The long `ProjectForm` still serves the admin's pages until PR 5b. PR 7 can add a start screen in front of `/builder/projects/new` and fill the wizard's values through `project`.
