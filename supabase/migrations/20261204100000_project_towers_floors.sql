-- Explore in 3D, step 1 (ADR-233, owner's plan of 4 Dec 2026): two optional boxes on the project form.
--   * tower_count: how many towers or blocks the project has (1 to 50);
--   * floor_count: the floors above the ground floor, the N of "G + N" (1 to 120).
-- Asked for an apartment, a flat and an office only; the 3D view guesses from total_units while they are blank.
-- Only adds: two nullable columns, range checks, a check that ties them to those property types, and column
-- grants. Nothing is dropped and no row is rewritten: every project keeps a blank value until its builder or the
-- admin fills it in. Optional for now (owner's decision D2); the form guard is not changed.
--
-- Rollback note: fix forward. Dropping the columns loses only these two numbers.

alter table public.projects
  add column tower_count smallint,
  add column floor_count smallint,
  add constraint projects_tower_count check (tower_count between 1 and 50),
  add constraint projects_floor_count check (floor_count between 1 and 120),
  add constraint projects_tower_floor_for_type check (
    (tower_count is null and floor_count is null) or property_type in ('apartment', 'flat', 'office')
  );

comment on column public.projects.tower_count is
  'Towers or blocks (1 to 50); only for an apartment, a flat or an office (ADR-233). Null = not given.';
comment on column public.projects.floor_count is
  'Floors above the ground floor, the N of G + N (1 to 120); same kinds as tower_count (ADR-233). Null = not given.';

-- Read by signed-in people (visitors read projects only through the public functions, login wall ADR-171);
-- written by the builder and the admin.
grant select (tower_count, floor_count) on table public.projects to authenticated;
grant insert (tower_count, floor_count) on table public.projects to authenticated;
grant update (tower_count, floor_count) on table public.projects to authenticated;
