-- Explore in 3D, step 7 amenities (ADR-233 part 3, owner's plan of 4 Dec 2026): the shared reader explore_projects
-- now also gives each project's own amenities list (the free text the builder or the admin typed, at most 30), so the
-- scene can draw a pool, a play area, a clubhouse, a jogging track or courts on the site. explore_city and
-- explore_builder read through it, so both gain the field. Nothing else changes: the same row rule (ADR-017), the
-- same fields, and the same grants (explore_city signed-in only, explore_builder open, explore_projects for the
-- database itself). The amenities are already public on the project page (public_project_detail).
-- Rollback note: nothing here is destructive. Fix forward with a new migration (the previous body is in
-- 20261204110000_explore_readers.sql).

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
        'amenities', to_jsonb(project.amenities)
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
