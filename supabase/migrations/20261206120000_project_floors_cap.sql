-- A project's G + N wins over the floors its flats name (owner's decision of 6 Dec 2026, ADR-233 amendment).
--   * A unit may not be put on a floor above its project's G + N (`projects.floor_count`, the N). Checked when a
--     unit is added, or when its floor changes; a save that leaves the floor as it was is not checked again, so a
--     unit already above G + N can still be marked sold or have its price changed.
--   * A project's G + N may not be set below the highest floor one of its units names. Checked only when G + N
--     changes to a number that is lower than before, or is given for the first time; raising it is always allowed.
--   * A blank G + N (null) limits nothing.
-- Both rules are for the people who use the forms (a builder or the admin); the database's own users (migrations,
-- seed and mock data loaded in the SQL editor) are not checked, as `guard_project_form()` does (ADR-148).
-- Only adds two trigger functions and their triggers. Nothing is dropped and no row is read or rewritten now:
-- existing units above their project's G + N (dev's mock data has some) stay as they are, and the 3D view leaves
-- them out (ADR-235).
-- The refusals are coded (errcode 23514) and say the number the form needs in DETAIL: the project's G + N for a
-- unit, the highest floor a unit names for a project.
--
-- Rollback note: fix forward. Dropping the two triggers removes the rules and loses no data.

create function public.guard_project_unit_floor()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  is_system constant boolean := current_user in ('postgres', 'supabase_admin', 'service_role');
  top_floor smallint;
begin
  if is_system or new.floor_number is null then
    return new;
  end if;
  if tg_op = 'UPDATE' and new.floor_number is not distinct from old.floor_number then
    return new;
  end if;
  select project.floor_count into top_floor
  from public.projects as project
  where project.id = new.project_id;
  if top_floor is not null and new.floor_number > top_floor then
    raise exception 'project_units.floor_above_top'
      using errcode = '23514', detail = top_floor::text;
  end if;
  return new;
end;
$$;

create function public.guard_project_floor_count()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  is_system constant boolean := current_user in ('postgres', 'supabase_admin', 'service_role');
  highest smallint;
begin
  if is_system or new.floor_count is null then
    return new;
  end if;
  if old.floor_count is not null and new.floor_count >= old.floor_count then
    return new;
  end if;
  select max(unit.floor_number) into highest
  from public.project_units as unit
  where unit.project_id = new.id;
  if highest is not null and highest > new.floor_count then
    raise exception 'projects.floor_count_below_units'
      using errcode = '23514', detail = highest::text;
  end if;
  return new;
end;
$$;

revoke execute on function public.guard_project_unit_floor() from public, anon, authenticated;
revoke execute on function public.guard_project_floor_count() from public, anon, authenticated;

comment on function public.guard_project_unit_floor() is
  'Refuses a unit floor above its project''s G + N, on insert or a floor change (ADR-233, 6 Dec 2026).';
comment on function public.guard_project_floor_count() is
  'Refuses setting or lowering a project''s G + N below the highest floor its units name (ADR-233, 6 Dec 2026).';

create trigger project_units_floor_within_top
  before insert or update of floor_number on public.project_units
  for each row execute function public.guard_project_unit_floor();

create trigger projects_floor_count_over_units
  before update of floor_count on public.projects
  for each row execute function public.guard_project_floor_count();
