# ADR-253 · RERA "applied, number awaited", and adding the number without a new review

- Status: Accepted. Owner in chat, 19 Dec 2026 (decisions 2, 11 and 18 of `docs/builder-posting-plan.md`, section 7).
- Date: 2026-12-22
- Related: ADR-148 (project form rules), ADR-252 (drafts), BR-41
- Class: C2 (schema, grants, a guard exception, new functions)

## Context

RERA was yes or no. A builder who had applied and was waiting for the number had to claim "not applicable" (a wrong public line) or could not save.

## Decision

1. **`projects.rera_status`:** `registered` (number required), `applied` (no number, no reason, an optional `rera_applied_on`) or `not_applicable` (public reason required).
2. **Expand only.** `rera_applicable` stays and is true for `applied` (RERA does apply). The trigger `projects_a_rera_sync` fills whichever column a writer did not give, so the app running during a rollout keeps working. A later migration drops the old column once production has this one.
3. **One change skips re-approval.** An `approved` project that is `applied` becomes `registered` with a number matching the app's pattern, with nothing else changed in the same save: it stays approved and public, and `rera_number_added_at` is set. Any other change goes to `pending`, as before. `updated_at`, the derived map point and the RERA columns are the only things not compared.
4. **The admin is told.** `admin_rera_follow_ups()` lists numbers added this way and projects still `applied` (drafts left out). `review_rera_number(project, 'checked' | 'send_back')` clears the mark, or puts the project back to `pending`. Both functions check for a super admin. The number added and the check are in the audit log, without the number.
5. **Public wording** is "RERA: applied, number awaited". The application date is shown to the admin and the builder only. The AI tools give `reraStatus` and are told never to say RERA does not apply for `applied`.

## Consequences

- A wrong or made-up number is public until the admin checks it. The pattern catches typos, not a fake number. A "not yet checked" mark on the public page needs approved wording and was not built.
- The search has no RERA filter, so there was nothing to change there. The sponsored card's "RERA registered" mark reads the number, which an applied project does not have.
- Rollback: `supabase/rollbacks/20261222120000.sql`. It refuses while an `applied` project exists.
- Tests: `supabase/tests/project_rera_status.test.sql`; unit tests of the form, schemas, views and the moderation service.
