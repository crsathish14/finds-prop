# ADR-256 · The builder's connected project steps

- Status: Accepted. Owner in chat, 19 Dec 2026 (the plan is `docs/builder-posting-plan.md`, sections 3, 5 and 9, PR 5, decisions 3, 4, 8, 13 and 18). The new words are drafts until the owner approves them.
- Date: 2026-12-22
- Related: ADR-252 (drafts in the database), ADR-254 (the server side), ADR-255 (the step parts in the Design Lab), ADR-148 (project form rules)
- Class: C1 (screens from approved parts and existing actions; no migration, no new action)

## Context

ADR-254 gave the server its draft actions and ADR-255 gave the owner the step screens in the Design Lab. This pull request connects them on the builder's pages. The admin's pages were connected in a second pull request (PR 5b, below).

## Decision

1. **One wizard for new and for edit.** `/builder/projects/new` and `/builder/projects/{id}` render `ProjectWizard` (`features/project-editor`). The step is in the address (`?step=type`, `place`, `price`, `status`, `media`, `review`). It is changed with the browser's own history, so Back and Forward move between steps. The page passes the actions as props, as the long form did with `save`.
2. **A draft is made when step 2 is continued.** Steps 1 and 2 are held in the browser. Continue on the place step calls `createMyDraft` once, with one idempotency key for the attempt, and moves to `/builder/projects/{id}?step=price`. From then on Continue saves its step with `saveMyDraftStep`; Back does not save, the step is saved before the project is sent; "Save and exit" saves and goes to the list. When the draft limit is reached the page says so and keeps what was typed.
3. **A project that was sent keeps one save at the end** (plan decision 18). Edits are held in the browser and sent once with `updateMyProject`; the review says that a change sends the project back to Pending.
4. **Sending** calls `submitMyProject`. What is missing is listed on the review with "Fix this", which opens that step; Continue then returns to the review.
5. **Asking before clearing.** A change of project type, property type or offer type that would empty answers on later steps (BHK, area, towers and floors, deposit and maintenance, price type) asks first. The logic is `lostByChange` in `wizard-state.ts`, moved from the Design Lab demo.
6. **The Drafts tab.** Drafts are left out of All and its count. They show in a card above the list ("Continue where you stopped", days left, saved date) and under the tab Drafts, with Continue and Delete draft. A draft is deleted after a question, with `deleteMyDraft`.
7. **Drafts stay out of the Units page picker** (`readMyProjectOptions` leaves out `moderation = 'draft'`).
8. **Analytics** (names and counts only, never project text, through the existing consent-gated helper): `builder_project_step` (step, mode), `builder_project_step_problems` (step, count), `builder_project_draft_created`, `builder_project_send_blocked` (count), `builder_project_sent` (mode).
9. **Not built:** errors are checked on Continue and cleared on change, not when a box is left (the parts have no blur event); the "check this" marks and the AI start screen belong to PR 7 to 9.

## Consequences

The builder posts and edits in steps and can leave and come back. The long `ProjectForm` still serves the admin's pages until PR 5b. PR 7 can add a start screen in front of `/builder/projects/new` and fill the wizard's values through `project`.

## Part 2: the admin's pages (PR 5b)

10. **The same wizard, with `scope="admin"`.** `/admin/projects/new` and `/admin/projects/{id}` render `ProjectWizard` with the admin's actions (`createDraft`, `saveDraftStep`, `submitProject`, `updateProject`), the builders and the forms. The steps are the builder's six plus the Admin step before the review, so "Send for approval" stays last.
11. **A new project starts with "Who is this project for?"** (plan section 5). The builder is sent with the first `createDraft`; it cannot change afterwards (the database refuses it), so the Admin step offers that one builder. Back from the first step returns to the question.
12. **"You are editing for {builder}"** is shown on every step once the builder is known (`ProjectEditingBanner`, in the shell's alert slot).
13. **The Admin step's boxes** (page title, page address, description, enquiry form, price trends) belong to no draft step, so only `updateProject` can save them, and it asks the whole form. They are therefore held in the browser and saved with the whole form when the admin sends a draft, and at "Save and exit" when the form is already complete. An incomplete draft cannot keep them yet. A project that was sent is saved once with `updateProject`; the admin's save needs no new approval, so there is no approval warning and the last button says "Save project". A rename of a draft can make the server suggest a new page address; the wizard takes the stored one after each step save.
14. **Audit.** The database audits projects with the actor (`action-config.ts`), so the admin's saves, drafts and deletes record who did them; the wizard adds no audit call.
15. **The long `ProjectForm` is retired** with its two test files, and the words only it used (`nav`, `sections`, `alert`, `warning`, the cancel and notes of the save bar, the created toasts) are removed from `en.json`. The domain parts it used (`ProjectFields`, `ProjectFormLayout`, `ProjectSaveBar`, `ProjectSectionNav`) stay: other editors and the Design Lab use them.
16. **New words:** `builderPortal.postProject.admin.startTitle` and `startText`.

## Part 3: the Admin step saves on its own (follow-up)

17. **Replaces the first half of point 13.** The Admin step's boxes (page address, page title, meta description, enquiry form, price trends) are saved by their own action, `saveDraftAdmin` (`saveAdminStep` in `draft-service.ts`; super admin only; counted with the project saves). It does not ask for a complete project, so an incomplete draft keeps them. The wizard calls it on Continue from the Admin step, at "Save and exit" and before a draft is sent, whenever a box was touched; Back does not save, as on the other steps. A project that was sent is still saved once with `updateProject`.
18. **Only a draft.** `saveAdminStep` refuses a project that is not a draft (`CONFLICT`). A page address that another project has is refused as before (`validation.slugTaken`); the address and each other box are checked by the long form's own rules. Validation for a project that is sent is unchanged (`submit_project`, `completeProjectSchema`).
19. **Only the admin, in the database too** (migration `20261222150000_project_admin_boxes.sql`, C2, replaces `guard_projects` of `20261222120000` with two added rules). The enquiry form (`projects.form_admin_only`) and the price trends (`save_project_price_trends`) were the admin's alone already. The page title and the meta description were not: a builder could write them straight to the table. A builder now cannot change either (`projects.seo_admin_only`) or start a project with one (`projects.initial_values`); a builder's edit that leaves them as they are still works. The page address is not limited for a builder in the database, because the builder's own steps make it from the name and city; it stays unique and locked once the project has been moderated. Rollback: `supabase/rollbacks/20261222150000.sql`.
20. **Tests.** `UT-draft-service` (save, leave out, blank, taken address, not a draft), `UT-draft-actions` (a builder, a customer and a visitor are refused), `IT-project-wizard` (Continue, Save and exit and send on an incomplete draft), `IT-project-drafts` (save, reload, refusal for a builder through the service and the table) and `DB-TRG-projects-seo-admin-only` (`supabase/tests/project_admin_boxes.test.sql`). No new words.

## Part 4: answers the AI filled survive the move to the draft (bug fix, 23 Dec 2026)

21. **The bug.** A new project is held in the browser, and Continue on the place step made the draft from the type and place boxes only, then moved to the draft's own address. That page mounts a new wizard from the stored draft, so the AI-filled price, status, RERA and details answers and their "Check this" marks were gone (chat, pasted text and brochure alike; "Save and exit" lost them too; the admin's pages are the same wizard).
22. **The fix.** When the draft is made, the wizard saves each later step that holds an answer (`stepHasAnswers`: price, status, details) with the same `saveStep` action the steps use, one call per step, so the stored draft has them before the page moves and after "Save and exit". A project filled by hand has nothing there and makes no extra call. Nothing changes on the server.
23. **The marks and a refused step.** What the server cannot hold goes to the draft's wizard in `wizard-carry.ts`: a small note in the module's memory, keyed by the draft's id, used once (a full page load finds none and shows what is stored). It carries the boxes still marked "Check this", and for a step the server refused, that step's boxes as typed, the server's words for each box, and the step as still to be saved. A refusal stops nothing: the other steps are saved, the draft opens on the first refused step with its message on the box, and Continue, Back, Save and exit and Send save that step again. A failure that is not about a box (a network error, say) is said in one toast and treated the same way.
24. **"Save and exit" with a refusal** opens the draft on the refused step instead of leaving, so the refused answers are not dropped by leaving; with nothing refused it saves and goes to the list as before. The marks are not kept after "Save and exit" (the draft is not opened).
25. **Tests.** `IT-project-wizard-carry` (saved later steps, the remount with marks, Save and exit, the admin, a refused step, a failure that is not about a box) and `UT-wizard-state` (`stepHasAnswers`). No new words, no migration.
