# ADR-254 · The server side of the stepped builder flow

- Status: Accepted. Owner in chat, 19 Dec 2026 (the plan is `docs/builder-posting-plan.md`, sections 3 and 6, PR 3).
- Date: 2026-12-22
- Related: ADR-148 (project form rules), ADR-252 (drafts), ADR-253 (RERA applied), ADR-058 and ADR-146 (media sweep), BR-41
- Class: C2 (a migration with a definer function; a new failure reason; the sweep deletes files of a second bucket)

## Context

ADR-252 gave the database drafts and `submit_project`. The screens need actions that save a half-finished project without the long form's all-or-nothing check, and two things ADR-252 left open: files of deleted drafts stayed in storage, and two counts included drafts.

## Decision

1. **Actions**, one for the admin (acting for a builder) and one for the builder, as the long form has: `createDraft` / `createMyDraft`, `saveDraftStep` / `saveMyDraftStep`, `deleteDraft` / `deleteMyDraft`, `submitProject` / `submitMyProject`. No input carries a status, and a builder's input carries no builder id. Each counts against `project_save`; create has an idempotency key.
2. **Schemas** (`features/project-editor/draft-schemas.ts`) are built from the long form's boxes. A step save (`type`, `place`, `price`, `status`, `media`) is lenient: a box left out is kept, a blank one is emptied, a given one is checked. A new draft needs name, city and locality, because the database asks them of every project; so a draft is created when step 2 is continued, not step 1.
3. **Rules are shared.** The row of a draft comes from `projectRowFrom`, so a changed answer empties what no longer applies (ADR-148). Sending runs the long form's own schema over what is stored, then the required extra boxes, then `submit_project`.
4. **The page address** of a draft is made from the name and city, with a short random tail when taken. A rename remakes it only if it was made this way, so an address the admin typed stays.
5. **Only a draft** is saved step by step or deleted here. Sent and live projects are edited with the existing update actions (BR-41). A rejected project can be sent again with `submitProject`.
6. **A full draft cap** answers `FORBIDDEN` with the reason `DRAFT_LIMIT`, so the screen can say so in its own words.
7. **Sweep.** `orphan_project_files()` lists `project-media/<uuid>/` files whose project is gone, that no project or unit names, and that are a day old; the hourly sweep removes them. This covers a project the admin deletes too.
8. **Counts.** `builder_insights()` and `admin_builder_overview()` leave drafts out.

## Consequences

- A file removed from a project that still exists stays in storage, as before.
- Files of deleted projects already in storage are removed on the first sweep after the migration, in environments where the sweep is armed.
- Rollback: `supabase/rollbacks/20261222130000.sql`.
- Tests: `draft-schemas`, `draft-service`, `draft-actions` and `sweep` unit tests; `tests/integration/project-drafts.test.ts`; `supabase/tests/project_draft_follow_ups.test.sql`.
