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
5. **Readable by signed-in people** (visitors read projects only through the public functions, login wall ADR-171): `select` to signed-in people, `insert` and `update` to signed-in people (row rules decide whose project).

## Consequences

- Tests: `supabase/tests/projects.test.sql` (an apartment with towers and floors is saved; 0 towers, 121 floors and towers on a villa are refused); unit tests for the schema, the form helpers and the service.
- The generated types gain the two columns (written by hand, as before; CI compares them with the real ones).
- Rollback: nothing is destructive. Drop the two columns in a new migration; only these two numbers are lost.
- Production: the migration reaches production only through the release workflow, run by the owner.

### Part 2: three readers for the 3D view (step 2 of the plan)

6. **`explore_city(p_city)`**: every live project of one city that has a map point, as a JSON list with only what the scene draws: id, slug, name, builder id and name, property type, status, locality, city, latitude, longitude, total units, land area, towers, floors, possession month, the first picture's path, the Featured flag and whether the builder is sponsored (either list of the `sponsored_builders` setting, ADR-191). A whole city is a list, so **signed-in people and the server only** (login wall ADR-171, owner's decision D1). The city is matched with `city_key`, so spaces and capitals do not matter.
7. **`explore_builder(p_builder)`**: the same fields for one active builder's live projects, with or without a map point (so the builder's world can say how many are not placed yet). A small fixed set for one builder, **open to visitors** like `builder_listings` (ADR-231).
8. **`explore_floors(p_project)`**: one row per floor of one live project: how many flats are available, on hold and sold, the BHK kinds, the smallest and largest size and the facings on that floor (D5). **Never a price, a unit number or a floor plan.** Open to visitors like the project page. Units without a floor number are left out.
9. **Each repeats the public row rule** (ADR-017): an approved, published project of an active builder. Anything else gives an empty list, never an error. No phone, no email, no price anywhere.
10. **One shared reader.** `explore_projects(p_city, p_builder)` builds the list for both `explore_city` and `explore_builder`, so both draw the same building. Only the database itself and the server may run it.

## Consequences (part 2)

- Tests: `supabase/tests/explore_readers.test.sql` (grants, the row rule for each reader, the sponsored and Featured marks, no price and no phone); the function lists in `function_grants.test.sql` and `public_projections.test.sql` gain the new names.
- The generated types gain the four functions (written by hand; CI compares them).
- Rollback: drop the four functions in a new migration; nothing is stored by them.

### Part 3: each project's amenities in the readers (plan step 7, 5 Dec 2026)

11. **`explore_projects` also gives `amenities`**: the project's own amenities list (`projects.amenities`, free text, at most 30), as typed and in order, an empty list when there are none. `explore_city` and `explore_builder` read through it, so both gain the field. The list is already public on the project page (`public_project_detail`), so nothing new is shown to anyone. Migration `20261205120000_explore_amenities.sql` replaces the shared reader's body only; the grants stay the same (`explore_city` signed-in only, `explore_builder` open, `explore_projects` for the database itself) and are stated again in the file.
12. **The scene decides what to draw** (ADR-235 "Step 7: amenities"): the names are matched to the kinds it can draw, and unknown names draw nothing. A guest's made-up city never carries a real list.

## Consequences (part 3)

- Tests: `supabase/tests/explore_readers.test.sql` (the list in a city row and a builder's world, an empty list for a project without amenities, the shared reader's grants unchanged).
- The generated types do not change (the readers return `jsonb`).
- Rollback: re-create `explore_projects` from `20261204110000_explore_readers.sql` in a new migration; nothing is stored.
- Production: the owner runs the migration through the release workflow.

### Part 4: G + N wins over the floors the units name (owner, 6 Dec 2026)

Marina Skyview on dev is G + 3 while its mock flats sit on floors 1 to 9, and nothing stopped a builder from making the same mistake. The owner decided on 6 Dec 2026 that a project's G + N, once given, wins.

13. **A unit may not be put above its project's G + N.** Trigger `project_units_floor_within_top` (`guard_project_unit_floor()`) refuses a unit whose `floor_number` is above `projects.floor_count`, on insert or when the floor changes, with `project_units.floor_above_top` (errcode 23514, DETAIL = the project's N). A blank G + N limits nothing; a unit without a floor, a ground floor (0) and a basement are always allowed. A save that sends the floor unchanged is not checked again, so a unit that is already above G + N can still be marked sold or repriced.
14. **G + N may not go below a unit.** Trigger `projects_floor_count_over_units` (`guard_project_floor_count()`) refuses lowering G + N, or giving it for the first time, below the highest floor one of the project's units names, with `projects.floor_count_below_units` (DETAIL = that floor). Raising it and clearing it are always allowed.
15. **Same pattern as the form guard** (`guard_project_form()`, ADR-148/160): the rules are for the people who use the forms (a builder or the admin); the database's own users (migrations, seed, mock data loaded in the SQL editor) are not checked. No existing row is read or rewritten when the migration runs.
16. **On the forms.** Every write of `project_units.floor_number` goes through one store (`src/features/units/service.ts`, used by both the builder's and the admin's Units page); there is no bulk or import path. The zod schemas cannot see the project's G + N, so the database is the one check, and the services turn its refusals into a message on the box: `mapUnitError` puts `validation.unitFloorAboveTop` (with `top`) on the floor box, `mapProjectError` puts `validation.floorCountBelowUnits` (with `highest`) on the G + N box. The number comes from DETAIL (`src/lib/error-detail.ts`).

## Consequences (part 4)

- Migration `20261206120000_project_floors_cap.sql`; tests `supabase/tests/project_floors_cap.test.sql` (above, equal, blank G + N, unchanged floor, lowering refused, raising allowed, the admin, existing rows untouched, the database's own user).
- Two new visitor-facing sentences in `en.json` await the owner's approval (D8).
- Production had no project with G + N filled when this was written (6 Dec 2026), so nothing there breaks the rule; dev's mock data does, and the 3D view leaves those units out (ADR-235 "G + N wins").
- Production: the owner runs the migration through the release workflow. Until then the forms work as before.
- Rollback: drop the two triggers in a new migration; nothing is stored by them.
