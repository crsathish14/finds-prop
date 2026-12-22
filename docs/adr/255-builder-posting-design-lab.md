# ADR-255 · The builder's project steps in the Design Lab

- Status: Accepted. Owner in chat, 19 Dec 2026 (the plan is `docs/builder-posting-plan.md`, sections 3, 5 and 9, PR 4). The words are drafts until the owner approves them.
- Date: 2026-12-22
- Related: ADR-253 (RERA applied), ADR-254 (the server side), ADR-148 (project form rules), ADR-020 (Design Lab)
- Class: C1 (components and boards only; no page, no server code, no migration)

## Context

PR 5 will connect a stepped flow for new and edited projects. The plan says the screens come from the Design Lab first, so the owner can see every state before anything is wired (R-FE-20).

## Decision

1. **Seven step parts**, each with no state and no fetch: `ProjectStepType`, `ProjectStepPlace`, `ProjectStepPrice`, `ProjectStepStatus`, `ProjectStepMedia`, `ProjectStepReview` and, for an admin only, `ProjectStepAdmin`. They read the same values, errors and `onChange` as the long form (`ProjectFieldsProps`), so the two cannot drift. Which boxes apply is still `appliesOf` and `reconcile` in `features/project-editor`; the page calls them.
2. **The frame is the seller wizard's** (`WizardShell`, `WizardFooter`, `ChoiceCards`, `ReviewList`, `NextSteps`, `ConfirmDialog`). Questions with a few answers are cards, not dropdowns. The review step lists what to fix with a "Fix this" button per box and says the approval note once.
3. **The Admin step sits before Review**, so "Send for approval" stays the last, and only, teal button. The plan's step list shows it last; PR 5 may still order the list differently, since the parts do not know their place.
4. **Two more parts**: `ProjectEditingBanner` ("You are editing for {builder}") and `ProjectDraftsCard` ("Continue where you stopped", with the days left and Delete draft).
5. **The two RERA lists of ADR-253 become a shared part**, `ReraFollowUpAlerts`, so they have a picture. The connected `ReraFollowUpLists` keeps its behaviour and only passes rows and words.
6. **Two boards**: `/design-system/builder` (the six steps and the Drafts card) and `/design-system/builder-admin` (banner, Admin step, RERA lists). The demos take their words from `builderPortal.postProject` and `admin.projectForm` in `en.json`, so the words shown are the words that ship.
7. **Words.** All new words are in `builderPortal.postProject` and are listed in the PR description for approval. The failure reason `DRAFT_LIMIT` has its wording there (`draftLimit`); the page shows it when a new draft is refused.

## Consequences

PR 5 has parts to connect and wording to reuse. The demos hold sample logic (the "Buyers will see" line, the question before a change clears the BHK options); PR 5 moves that logic to the feature.
