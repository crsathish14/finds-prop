# ADR-276 · The posting forms ask new project or resale

- Status: Accepted for build. Owner asked on 2 Jan 2027 for step 2 of `RESALE_AND_NEW_PROJECTS_PLAN.md` (outside the repository). The owner approved the new words for the screens on 2 Jan 2027.
- Date: 2027-01-02
- Amends: ADR-275 (the database part), ADR-254 (drafts), ADR-257, ADR-259 and ADR-260 (AI fill-in and the builder AI chat)
- Class: C1. No migration, no dependency.

## Context

ADR-275 added `projects.sale_type`, but nothing asked for it, so every project posted since is empty and counts as new.

## Decision

1. **The question.** A project for sale is asked "new project or resale" on the type step of the stepped flow (builder and admin), with neither chosen. It must be answered. A project for rent is not asked and stores nothing.
2. **Every save path refuses it missing.** The Zod rules ask for it wherever a complete project is saved or sent. A draft may be saved without it. The database is unchanged and still accepts an empty value.
3. **A resale is never a new launch.** The status choices leave "New launch" out for a resale, and changing a new launch to a resale asks before it empties the status. The database check of ADR-275 stays behind this.
4. **Projects posted before the question** that are not drafts open with "new project" chosen, which is how they are already listed. A draft has to choose.
5. **AI fill-in and chat.** The model gives the value only when the text says resale, new project or new launch. The chat asks for it after sale or rent. Prompt versions: `builder-fill-2`, `builder-fill-pdf-3`, `builder-chat-2`.
6. **Chat fix found on the way.** An answer on its own about a box that depends on an earlier one ("resale", "for rent") was checked against an empty project and dropped. It is now checked against the project as filled so far.
7. **Admin list.** A resale carries a "Resale" label.

## Consequences

- The long project form component does not ask: no screen of the app uses it.
- The public pages do not change yet. This and the pages change are meant to be released together.

## Tests

The project editor, project moderation and project step unit tests, and `project-editor.test.ts` and `project-drafts.test.ts` under `tests/integration`.
