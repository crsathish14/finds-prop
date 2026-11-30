# ADR-227 · A project can be saved, like a home

- Status: Accepted. Owner in chat, 29 and 30 Nov 2026: PR 2 of `SAVED_AND_ENQUIRIES_PLAN.md` approved; for customers a project is a home, so saved homes and projects are one list with the home words.
- Date: 2026-11-30
- Related: ADR-226 (buyer interest: "saved" earns 3 points), ADR-225 (PR 1 of the same plan), ADR-220 (the chat's cards page), ADR-193 (Developer spotlight), FR-ACC-02, BR-53, BR-54
- Class: C2. A migration (a new table with row rules), the saved actions and reads, the Saved tab, a heart slot on the project card and the spotlight.

## Context

Only homes could be saved (`saved_properties`). Project cards and the project page had no heart, so a customer could not keep a project, and the AI chat even told customers to save a project "from its project page", where there was no button. With buyer interest on (ADR-226), a project could earn at most 3 points a day from the site, because "saved" was out of reach.

## Decision

1. **`saved_projects`** (account, project, time; one row per account and project), with the same rules as `saved_properties`: a signed-in customer with a verified phone inserts only `project_id` (the account is `auth.uid()`), and only for a live project (`project_is_live`); they read and delete only their own rows; the admin reads all; nobody updates a row. Deleting the account or the project deletes the rows.
2. **One heart, one set of words.** `SaveProjectButton` and `SaveProjectAction` reuse the home heart and the existing words ("Save to shortlist", "Remove from saved homes", "Save home", "Saved", "Saved to your dashboard", "Removed from saved homes", "We couldn't save that home. Please try again."). The browser keeps one saved set: a home by its short id, a project as `project:{slug}`, so a signed-out tap on a project is remembered over sign-in like a home.
3. **Where the heart is.** Every project card that links to a project page draws the heart the page gives in a new `save` slot: the projects page, the projects among the search results, an agent's page, the AI chat's cards page and the Saved tab; the homepage Developer spotlight's project cards take it through `renderSave`. The project page has "Save home" beside "Ask AI". The sponsored Featured project cards and the sign-in wall's sample cards stay without one. The card draws nothing without the slot, so the Design Lab specimens are unchanged.
4. **The Saved tab** shows saved homes and projects in one list, newest saved first, at most 60 in all, with no headings; the empty state and the subtitle stay. The tab's number counts both. A project that is no longer live leaves the list without a word, as a sold home does.
5. **Buyer interest.** With `FLAG_BUYER_INTEREST` on, saving a project records `saved` for the project (`source: "site"`) after the answer, exactly as saving a home does; the database counts it once in 30 days.

## Consequences

- Production needs the migration `20261130150000_saved_projects.sql` applied by hand before the app is deployed: the new app reads `saved_projects` for every signed-in visitor's hearts and the Saved tab.
- Two new Server Actions at `verified-phone` (`saveProjectAction`, `unsaveProjectAction`).

## Tests

`DB-RLS-saved-projects`, `DB-CON-saved-projects-unique`, `DB-PRIV-saved-projects` (`supabase/tests/saved_projects.test.sql`, and the `saved_projects` rows of the RLS matrix); `UT-saved-projects` (the service, the saved set, the merged list and count, the card slots, the chat's project heart); `IT-saved-projects` (`tests/integration/saved-projects.test.ts`: the store against a real database, including a builder's own pending project).
