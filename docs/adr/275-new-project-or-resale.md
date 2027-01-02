# ADR-275 · A project for sale is a new project or a resale

- Status: Accepted. Owner decision in chat on 2 Jan 2027 (`RESALE_AND_NEW_PROJECTS_PLAN.md`, outside the repository), with the database step approved for build the same day. The words of the posting screens were approved on 2 Jan 2027 (ADR-276).
- Date: 2027-01-02
- Amends: ADR-214 (sale or rent for every project), ADR-219 (the rent projects section, replaced when the pages change)
- Related: ADR-171 (the login wall), ADR-232 (projects in the home rows)
- Class: C2 (migration `20270102100000_project_sale_type.sql`). No dependency.

## Context

Resale and rent lists the homes customers post. Builders and agents post projects, which are all listed under Projects whether they are new, a resale or for rent. A project records sale or rent, but not new or resale.

## Decision

1. **Where a project belongs.** Rent and resale belong to Resale and rent; a new project belongs to Projects. Resale and rent will show homes and projects in one list, and Projects will show new projects only.
2. **A new column, `projects.sale_type`:** `new` or `resale` for a project for sale, empty for a rent project. A third `offer_type` value was not used, because much of the code asks only "is it rent?".
3. **Empty on a sale project counts as new**, so the app that is running while this is deployed keeps working. The database does not fill it in: the builder will have to choose.
4. **Every existing project that is not for rent is marked `new`** by the migration, drafts included, without changing `updated_at` and without a new review.
5. **A rent project never keeps a value** (trigger `projects_a_sale_type`), and **a resale is never a "new launch"** (a check).
6. **Review.** A builder changing the value on an approved project sends it back to review, as any edit does (BR-41). An admin's change does not.
7. **Reads.** `public_project()`, `home_projects()`, `builder_listings()`, `agent_listings()` and `admin_project_overview()` give the value. `live_project_list()` gives it and takes `p_market`, `new` or `resale_rent`, applied before its limit; without it the list is as before. A signed-in person may read the column; a visitor may not.

## Consequences

- Nothing on any screen changes yet. The question in the posting forms and the AI fill-in, and the listing on the two pages, come in later pull requests, which are released together.
- A sale project posted before the forms ask has an empty value and is listed as new.
- Some projects marked `new` by the migration may really be resales; the admin can change them once the form asks.

## Tests

pgTAP `project_sale_type.test.sql` (DB-CON-projects-sale-type, DB-TRG-projects-sale-type, DB-FN-live_project_list-market, DB-FN-project-reads-sale-type), and the readable columns in `public_projections.test.sql`. The one-time marking of existing rows is checked on dev after the deploy.
