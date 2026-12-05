-- Real buildings in 3D, PR 2 "the data" (ADR-237 part 2, owner's plan of 6 Dec 2026, decisions D1, D2 and D4): each
-- apartment, flat or office project may carry one building description, the short JSON a Claude chat writes from the
-- builder's elevation picture (the rules are in src/features/explore/elevation/schema.ts).
--   * projects.elevation: the description the 3D view draws; projects.elevation_previous: the one saved before it, so
--     the admin can undo. Both nullable and empty by default; no row is rewritten.
--   * Only the super admin writes them, through admin_set_project_elevation (save, or remove with null) and
--     admin_undo_project_elevation. No signed-in person, builders included, gets a column grant: not to read, insert
--     or update them, even on their own project. The admin reads them through admin_project_elevation.
--   * Saving needs the project's G + N (floor_count) filled in (D2): the building's height comes from it.
--   * A description is a JSON object of at most 16384 bytes as compact JSON text (ELEVATION_LIMIT_BYTES), counted by
--     json_compact_bytes, the same way the app counts it (the database's own text adds a space after each comma and
--     colon, so its length is not used).
--   * Each change is recorded in the audit log as project.elevation_changed (ADR-028, ADR-123): whether there was a
--     description before and after and its size, never the description itself.
--   * The 3D readers (explore_projects, through explore_city and explore_builder) also give the description, so the
--     /explore page and the project page's turntable draw it. The grants stay as they were.
-- Rollback note: nothing here is destructive. Fix forward with a new migration; dropping the two columns loses only the
-- descriptions (they are made from pictures the owner keeps, so they can be written again). The readers' previous
-- body is in 20261205120000_explore_amenities.sql.

-- 1. The compact size of a JSON value in bytes, as JSON.stringify writes it: no spaces between items. Pure; signed-in
-- people may run it because the column check below runs with the rights of whoever updates a project.
create function public.json_compact_bytes(p_value jsonb)
returns integer
language plpgsql
immutable
strict
set search_path = ''
as $$
declare
  total integer;
begin
  case jsonb_typeof(p_value)
    when 'object' then
      select coalesce(
        sum(octet_length(to_jsonb(item.key)::text) + 1 + public.json_compact_bytes(item.value)) + count(*) - 1,
        0
      ) + 2
      into total
      from jsonb_each(p_value) as item;
    when 'array' then
      select coalesce(sum(public.json_compact_bytes(item.value)) + count(*) - 1, 0) + 2
      into total
      from jsonb_array_elements(p_value) as item(value);
    else
      total := octet_length(p_value::text);
  end case;
  return total;
end;
$$;

revoke execute on function public.json_compact_bytes(jsonb) from public, anon, authenticated;
grant execute on function public.json_compact_bytes(jsonb) to authenticated, service_role;

-- 2. The two columns and their rules.
alter table public.projects
  add column elevation jsonb,
  add column elevation_previous jsonb,
  add constraint projects_elevation_shape check (
    elevation is null
    or (jsonb_typeof(elevation) = 'object' and public.json_compact_bytes(elevation) <= 16384)
  ),
  add constraint projects_elevation_previous_shape check (
    elevation_previous is null
    or (jsonb_typeof(elevation_previous) = 'object' and public.json_compact_bytes(elevation_previous) <= 16384)
  ),
  add constraint projects_elevation_for_type check (
    (elevation is null and elevation_previous is null) or property_type in ('apartment', 'flat', 'office')
  );

comment on column public.projects.elevation is
  'The building description the 3D view draws (ADR-237): a JSON object of at most 16 KB. Apartments, flats and offices only. Written only by admin_set_project_elevation and admin_undo_project_elevation.';
comment on column public.projects.elevation_previous is
  'The description saved before the current one, for undo (ADR-237). Same rules as elevation.';

-- No grant on either column to anon or authenticated (the table's grants are column grants, ADR-017), so nobody can
-- read or write them directly; the functions below are the only way in.

-- 3. A project that stops being an apartment, a flat or an office loses its description (and the one before it), the
-- same way the form clears towers and floors for those kinds (ADR-233). Without this the builder's edit would be
-- refused by the check above, and the builder cannot see why. The change is recorded by the audit trigger below.
create function public.clear_project_elevation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.property_type is distinct from old.property_type
    and (new.property_type is null or new.property_type not in ('apartment', 'flat', 'office'))
  then
    new.elevation := null;
    new.elevation_previous := null;
  end if;
  return new;
end;
$$;

revoke execute on function public.clear_project_elevation() from public, anon, authenticated;

create trigger projects_clear_elevation
  before update of property_type on public.projects
  for each row execute function public.clear_project_elevation();

-- 4. The audit entry: whether there was a description before and after, its size, and whether the change brought the
-- previous one back (undo). Never the description itself.
create function public.audit_project_elevation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.audit_write(
    'project.elevation_changed', 'project', new.id::text,
    jsonb_build_object(
      'had', old.elevation is not null,
      'has', new.elevation is not null,
      'bytes', coalesce(public.json_compact_bytes(new.elevation), 0),
      'undo', old.elevation_previous is not null
        and new.elevation is not distinct from old.elevation_previous
        and new.elevation_previous is not distinct from old.elevation
    )
  );
  return null;
end;
$$;

revoke execute on function public.audit_project_elevation() from public, anon, authenticated;

-- Not "update of elevation": a column trigger fires only when the statement names the column, and the kind trigger
-- above clears it without naming it.
create trigger projects_audit_elevation
  after update on public.projects
  for each row
  when (old.elevation is distinct from new.elevation)
  execute function public.audit_project_elevation();

-- 5. The admin's read: one project's description, the previous one, and what the box needs to check it (kind, towers,
-- G + N). The same shape is answered by the two writers below.
create function public.admin_project_elevation(p_project uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  answer jsonb;
begin
  if (select auth.uid()) is null or not (select public.is_super_admin()) then
    raise exception 'project.not_allowed' using errcode = '42501';
  end if;
  select jsonb_build_object(
    'id', project.id, 'slug', project.slug, 'name', project.name,
    'property_type', project.property_type,
    'tower_count', project.tower_count, 'floor_count', project.floor_count,
    'elevation', project.elevation, 'elevation_previous', project.elevation_previous
  )
  into answer
  from public.projects as project
  where project.id = p_project;
  if answer is null then
    raise exception 'project.not_found' using errcode = 'P0002';
  end if;
  return answer;
end;
$$;

-- 6. Saves a description (the current one becomes the previous one), or removes it with null (the current one becomes
-- the previous one, so undo brings it back). Saving the description already there, or removing when there is none,
-- changes nothing. The app checks the description with the full rules first; the database holds the rules that must
-- never be walked around: the admin only, the kind of project, G + N filled in, an object, the size.
create function public.admin_set_project_elevation(p_project uuid, p_description jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  target public.projects%rowtype;
begin
  if (select auth.uid()) is null or not (select public.is_super_admin()) then
    raise exception 'project.not_allowed' using errcode = '42501';
  end if;
  if p_description is not null and (
    jsonb_typeof(p_description) <> 'object' or public.json_compact_bytes(p_description) > 16384
  ) then
    raise exception 'project.elevation_invalid' using errcode = '22023';
  end if;

  select * into target from public.projects as project where project.id = p_project for update;
  if not found then
    raise exception 'project.not_found' using errcode = 'P0002';
  end if;

  if p_description is not distinct from target.elevation then
    return public.admin_project_elevation(p_project);
  end if;
  if p_description is not null then
    if target.property_type is null or target.property_type not in ('apartment', 'flat', 'office') then
      raise exception 'project.elevation_kind' using errcode = '55000';
    end if;
    if target.floor_count is null then
      raise exception 'project.elevation_floors' using errcode = '55000';
    end if;
  end if;

  update public.projects as project
  set elevation = p_description, elevation_previous = target.elevation
  where project.id = p_project;

  return public.admin_project_elevation(p_project);
end;
$$;

-- 7. Undo: the current and the previous description change places (after a remove, the removed one comes back). There
-- must be a previous one, and bringing it back needs G + N, as saving does.
create function public.admin_undo_project_elevation(p_project uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  target public.projects%rowtype;
begin
  if (select auth.uid()) is null or not (select public.is_super_admin()) then
    raise exception 'project.not_allowed' using errcode = '42501';
  end if;

  select * into target from public.projects as project where project.id = p_project for update;
  if not found then
    raise exception 'project.not_found' using errcode = 'P0002';
  end if;
  if target.elevation_previous is null then
    raise exception 'project.elevation_no_previous' using errcode = '55000';
  end if;
  if target.floor_count is null then
    raise exception 'project.elevation_floors' using errcode = '55000';
  end if;

  update public.projects as project
  set elevation = target.elevation_previous, elevation_previous = target.elevation
  where project.id = p_project;

  return public.admin_project_elevation(p_project);
end;
$$;

-- Each function checks for itself that the caller is the super admin; signed-in people may call them so the admin's
-- own session is used (no service role).
revoke execute on function public.admin_project_elevation(uuid) from public, anon, authenticated;
revoke execute on function public.admin_set_project_elevation(uuid, jsonb) from public, anon, authenticated;
revoke execute on function public.admin_undo_project_elevation(uuid) from public, anon, authenticated;
grant execute on function public.admin_project_elevation(uuid) to authenticated, service_role;
grant execute on function public.admin_set_project_elevation(uuid, jsonb) to authenticated, service_role;
grant execute on function public.admin_undo_project_elevation(uuid) to authenticated, service_role;

-- 8. The 3D readers give the description too. Only the shared reader's body changes (the previous body is in
-- 20261205120000_explore_amenities.sql); explore_city and explore_builder read through it. The description is only
-- the look of the building: no price, no phone.
create or replace function public.explore_projects(p_city text, p_builder uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with sponsored as (
    select coalesce(array_agg(distinct picked.id::uuid), '{}') as ids
    from public.site_settings as setting
    cross join lateral (
      select jsonb_array_elements_text(coalesce(setting.value -> 'featured', '[]'::jsonb)) as id
      union
      select jsonb_array_elements_text(coalesce(setting.value -> 'spotlight', '[]'::jsonb))
    ) as picked
    where setting.key = 'sponsored_builders'
      and jsonb_typeof(setting.value) = 'object'
      and jsonb_typeof(coalesce(setting.value -> 'featured', '[]'::jsonb)) = 'array'
      and jsonb_typeof(coalesce(setting.value -> 'spotlight', '[]'::jsonb)) = 'array'
      and picked.id ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', project.id, 'slug', project.slug, 'name', project.name,
        'builder_id', project.builder_id, 'builder_name', builder.name,
        'property_type', project.property_type, 'project_status', project.project_status,
        'locality', project.locality, 'city', project.city,
        'latitude', project.latitude, 'longitude', project.longitude,
        'total_units', project.total_units, 'land_area_acres', project.land_area_acres,
        'tower_count', project.tower_count, 'floor_count', project.floor_count,
        'possession_date', project.possession_date, 'cover_path', project.images[1],
        'featured', project.featured, 'sponsored', project.builder_id = any (sponsored.ids),
        'amenities', to_jsonb(project.amenities),
        'elevation', project.elevation
      )
      order by project.builder_id, project.created_at, project.slug
    ),
    '[]'::jsonb
  )
  from public.projects as project
  join public.builders as builder on builder.id = project.builder_id and builder.active
  cross join sponsored
  where project.moderation = 'approved' and project.published
    and (p_builder is null or project.builder_id = p_builder)
    and (
      p_city is null
      or (
        project.latitude is not null and project.longitude is not null
        and public.city_key(project.city) = public.city_key(p_city)
      )
    )
$$;

-- create or replace keeps the grants; they are stated again so this file reads on its own.
revoke execute on function public.explore_projects(text, uuid) from public, anon, authenticated;
grant execute on function public.explore_projects(text, uuid) to service_role;
