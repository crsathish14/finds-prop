-- Explore in 3D, step 2 (ADR-233 part 2, owner's plan of 4 Dec 2026): three readers for the 3D view at /explore.
--   explore_city(p_city)       every live project of one city that has a map point, with what the scene draws: id, slug,
--                              name, builder, property type, status, locality, latitude, longitude, units, acres, towers,
--                              floors, possession month, first picture, the Featured flag and whether the builder is
--                              sponsored (site setting sponsored_builders, ADR-191). A city-wide list, so signed-in people
--                              and the server only (login wall, ADR-171; owner's decision D1).
--   explore_builder(p_builder) the same fields for one active builder's live projects (with or without a map point, so the
--                              builder's world can say how many are not placed yet). A small fixed set for one builder, open
--                              to visitors like builder_listings (ADR-231).
--   explore_floors(p_project)  per floor of one live project: how many flats are available, on hold and sold, with the BHK
--                              counts, the smallest and largest size and the facings of the flats on it (owner's decision D5).
--                              Never a price, a unit number or a floor plan. Open to visitors like the project page.
-- Each repeats the public row rule (ADR-017): an approved, published project of an active builder or agent. Anything else
-- gives an empty list. Never a phone, an email or the owner's account.
-- Rollback note: nothing here is destructive. Fix forward with a new migration (drop the three functions if needed).

-- The live projects the scene draws, for one city (only those with a map point) or one builder (all of them), with
-- the sponsored mark from the sponsored_builders setting (either list, ADR-191). Shared by explore_city and
-- explore_builder so both draw the same building; for the database itself only.
create function public.explore_projects(p_city text, p_builder uuid)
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
        'featured', project.featured, 'sponsored', project.builder_id = any (sponsored.ids)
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

create function public.explore_city(p_city text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when public.city_key(p_city) is null then '[]'::jsonb
    else public.explore_projects(p_city, null)
  end
$$;

create function public.explore_builder(p_builder uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when p_builder is null then '[]'::jsonb else public.explore_projects(null, p_builder) end
$$;

create function public.explore_floors(p_project uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'floor', floor_row.floor_number, 'available', floor_row.available, 'hold', floor_row.hold,
        'sold', floor_row.sold, 'bhk', floor_row.bhk, 'area_min_sqft', floor_row.area_min_sqft,
        'area_max_sqft', floor_row.area_max_sqft, 'facings', floor_row.facings
      )
      order by floor_row.floor_number
    ),
    '[]'::jsonb
  )
  from (
    select unit.floor_number,
      count(*) filter (where unit.status = 'available') as available,
      count(*) filter (where unit.status = 'hold') as hold,
      count(*) filter (where unit.status = 'sold') as sold,
      coalesce(
        array_agg(distinct unit.bhk order by unit.bhk) filter (where unit.bhk is not null), '{}'
      ) as bhk,
      min(unit.area_sqft) as area_min_sqft,
      max(unit.area_sqft) as area_max_sqft,
      coalesce(
        array_agg(distinct unit.facing order by unit.facing) filter (where unit.facing is not null), '{}'
      ) as facings
    from public.project_units as unit
    join public.projects as project on project.id = unit.project_id
    join public.builders as builder on builder.id = project.builder_id and builder.active
    where unit.project_id = p_project
      and project.moderation = 'approved' and project.published
      and unit.floor_number is not null
    group by unit.floor_number
  ) as floor_row
$$;

revoke execute on function public.explore_projects(text, uuid) from public, anon, authenticated;
revoke execute on function public.explore_city(text) from public, anon;
revoke execute on function public.explore_builder(uuid) from public;
revoke execute on function public.explore_floors(uuid) from public;
grant execute on function public.explore_projects(text, uuid) to service_role;
grant execute on function public.explore_city(text) to authenticated, service_role;
grant execute on function public.explore_builder(uuid) to anon, authenticated, service_role;
grant execute on function public.explore_floors(uuid) to anon, authenticated, service_role;
