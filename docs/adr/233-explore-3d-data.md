# ADR-233 · Data for the 3D explore view: towers and floors, and its readers

- Status: Accepted. Owner in chat, 4 Dec 2026: approved the plan "Explore in 3D" (kept outside the repo as `EXPLORE_3D_PLAN.md`) with every recommended answer (D1 to D8), including "add two fields to the project form: number of towers/blocks and floors (G + N)" and "optional for now, with a guess until filled" (D2).
- Date: 2026-12-04
- Related: ADR-017 (the public row rule), ADR-148 (which boxes apply to which kind of project), ADR-160 (plot status and villa type), ADR-171 (login wall on lists), ADR-231 (builder page), ADR-234 (three.js)
- Class: C2 (migrations). No new dependency in this part.

## Context

The owner asked for a continuous 3D world at `/explore`: the city with every live project in its place, then a builder's sites, then one project, then the floors of a tower. The buildings are drawn by the app from the project's own data (level 1). A project knows its property type, its total units and its land area, but nothing says how many towers it has or how tall they are, so every apartment would be drawn the same height.

## Decision

### Part 1: two optional boxes on the project form (step 1 of the plan)

1. **`projects.tower_count`** (towers or blocks, 1 to 50) and **`projects.floor_count`** (floors above the ground floor, the N of "G + N", 1 to 120), both `smallint`, both nullable.
2. **Only for an apartment, a flat or an office.** A check ties them to those property types; the form shows them only for those, and the service clears them when the property type changes to another kind (the same pattern as ADR-148 and ADR-160).
3. **Optional (D2).** Old projects keep a blank and still save; the form guard is not changed. While they are blank the 3D view guesses from `total_units` (about four flats a floor, 12 floors, at most six towers). They may become required later by a new decision.
4. **Both forms.** The builder's and the admin's project forms share `ProjectFields`, so both get the boxes, with the hint "Floors above the ground floor: G + 12 means 12."
5. **Public** like the other facts on the project page: `select` to visitors and signed-in people, `insert` and `update` to signed-in people (row rules decide whose project).

## Consequences

- Tests: `supabase/tests/projects.test.sql` (an apartment with towers and floors is saved; 0 towers, 121 floors and towers on a villa are refused) and the public column list in `supabase/tests/public_projections.test.sql`; unit tests for the schema, the form helpers and the service.
- The generated types gain the two columns (written by hand, as before; CI compares them with the real ones).
- Rollback: nothing is destructive. Drop the two columns in a new migration; only these two numbers are lost.
- Production: the migration reaches production only through the release workflow, run by the owner.
