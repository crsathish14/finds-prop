-- A project for sale is a new project or a resale (owner, 2 Jan 2027; ADR-275). A rent project and a resale are
-- listed under Resale and rent, a new one under Projects. This is the database part: the column, the rows that
-- exist, and the reads. The app starts asking and listing in later pull requests.
--   1. projects.sale_type: 'new' or 'resale' for a project for sale, empty for a rent project. Empty on a sale
--      project counts as new, so an app that does not know the column yet keeps working.
--   2. Every project that exists and is not for rent is marked 'new'.
--   3. A rent project never keeps a value: projects_a_sale_type empties it, before every guard.
--   4. A resale is never a "new launch".
--   5. public_project(), home_projects(), builder_listings(), agent_listings() and admin_project_overview() give
--      the value. live_project_list() gives it too and can be asked for one market: p_market 'new' or
--      'resale_rent' (empty: both, as before), narrowed before the limit.
-- A builder changing the value on an approved project sends it back to review like any other edit (BR-41).
--
-- Rollback note: supabase/rollbacks/20270102100000.sql (reviewed, never run automatically). It refuses to run
-- while a project is a resale, because that answer would be lost.

alter table public.projects add column sale_type text;

-- The backfill is not an edit: `updated_at` (the age of a draft, the sitemap) stays as it was.
alter table public.projects disable trigger projects_updated_at;
update public.projects set sale_type = 'new' where offer_type is distinct from 'rent';
alter table public.projects enable trigger projects_updated_at;

alter table public.projects
  add constraint projects_sale_type_known check (sale_type in ('new', 'resale')),
  add constraint projects_resale_not_new_launch check (
    sale_type is distinct from 'resale' or project_status is distinct from 'new_launch'
  );

comment on column public.projects.sale_type is
  'new or resale for a project for sale, empty for rent; empty on a sale project counts as new (ADR-275).';

-- Read by signed-in visitors like the offer type (the login wall, ADR-171: no project column for anon); written
-- by the builder and the admin.
grant select (sale_type) on table public.projects to authenticated;
grant insert (sale_type) on table public.projects to authenticated;
grant update (sale_type) on table public.projects to authenticated;

-- Fires before every guard (trigger names sort in firing order), so a value written to a rent project is no edit.
create function public.projects_sale_type_sync()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.offer_type is not distinct from 'rent' then
    new.sale_type := null;
  end if;
  return new;
end;
$$;

revoke execute on function public.projects_sale_type_sync() from public, anon, authenticated;

create trigger projects_a_sale_type
  before insert or update on public.projects
  for each row execute function public.projects_sale_type_sync();

-- The reads. Apart from the new value, each is as it was; a replaced function keeps its grants.
create or replace function public.public_project(p_slug text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'project', jsonb_build_object(
      'id', project.id, 'slug', project.slug, 'name', project.name,
      'project_status', project.project_status, 'property_type', project.property_type,
      'plot_status', project.plot_status, 'villa_type', project.villa_type,
      'extra_fields', project.extra_fields,
      'offer_type', project.offer_type, 'sale_type', project.sale_type, 'price', project.price, 'price_type', project.price_type,
      'security_deposit', project.security_deposit, 'maintenance_per_month', project.maintenance_per_month,
      'area_min_sqft', project.area_min_sqft, 'area_max_sqft', project.area_max_sqft,
      'bhk_options', project.bhk_options, 'land_area_acres', project.land_area_acres,
      'total_units', project.total_units, 'possession_date', project.possession_date,
      'contact_phone', project.contact_phone, 'locality', project.locality, 'city', project.city,
      'advantages', project.advantages, 'nearby', project.nearby,
      'rera_status', project.rera_status, 'rera_applicable', project.rera_applicable, 'rera_number', project.rera_number,
      'rera_not_applicable_reason', project.rera_not_applicable_reason,
      'description', project.description, 'specifications', project.specifications,
      'amenities', project.amenities, 'images', project.images, 'floor_plans', project.floor_plans,
      'videos', project.videos, 'brochure_path', project.brochure_path,
      'seo_title', project.seo_title, 'seo_description', project.seo_description,
      'featured', project.featured,
      'builders', jsonb_build_object('id', builder.id, 'name', builder.name)
    ),
    'units', coalesce((
      select jsonb_agg(to_jsonb(shown) order by shown.floor_number nulls last, shown.unit_number)
      from (
        select unit.unit_number, unit.floor_number, unit.bhk, unit.area_sqft, unit.facing, unit.price,
          unit.status, unit.floor_plan_path
        from public.project_units as unit
        where unit.project_id = project.id
        order by unit.floor_number nulls last, unit.unit_number
        limit 20
      ) as shown
    ), '[]'::jsonb),
    'unit_count', (select count(*) from public.project_units as unit where unit.project_id = project.id),
    'available_count', (
      select count(*) from public.project_units as unit
      where unit.project_id = project.id and unit.status = 'available'
    ),
    'trend', coalesce((
      select jsonb_agg(to_jsonb(latest) order by latest.month desc)
      from (
        select trend.month, trend.price_per_sqft
        from public.project_price_trends as trend
        where trend.project_id = project.id
        order by trend.month desc
        limit 12
      ) as latest
    ), '[]'::jsonb)
  )
  from public.projects as project
  join public.builders as builder on builder.id = project.builder_id and builder.active
  where project.slug = p_slug and project.moderation = 'approved' and project.published
$$;

create or replace function public.home_projects(p_kind text, p_city text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  take integer;
begin
  if p_kind = 'featured' then
    take := 6;
  elsif p_kind = 'newest' then
    take := 8;
  elsif p_kind = 'star' then
    take := 12;
  else
    raise exception 'home.invalid_kind' using errcode = '22023';
  end if;
  return (
    select coalesce(
      jsonb_agg(
        jsonb_build_object(
          'slug', live.slug, 'name', live.name, 'project_status', live.project_status,
          'offer_type', live.offer_type, 'sale_type', live.sale_type, 'price', live.price, 'price_type', live.price_type,
          'bhk_options', live.bhk_options, 'locality', live.locality, 'city', live.city,
          'images', live.images, 'featured', live.featured, 'created_at', live.created_at,
          'builders', jsonb_build_object('id', live.builder_id, 'name', live.builder_name)
        )
        order by live.created_at desc, live.slug
      ),
      '[]'::jsonb
    )
    from (
      select project.slug, project.name, project.project_status, project.offer_type, project.sale_type, project.price,
        project.price_type, project.bhk_options, project.locality, project.city, project.images[1:1] as images,
        project.featured, project.created_at, project.builder_id, builder.name as builder_name
      from public.projects as project
      join public.builders as builder on builder.id = project.builder_id and builder.active
      where project.moderation = 'approved' and project.published
        and (p_kind = 'newest' or project.featured)
        and (public.city_key(p_city) is null or public.city_key(project.city) = public.city_key(p_city))
      order by project.created_at desc, project.slug
      limit take
    ) as live
  );
end;
$$;

create or replace function public.builder_listings(p_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with found as (
    select builder.id, builder.user_id, builder.name
    from public.builders as builder
    where builder.id = p_id and builder.kind = 'builder' and builder.active
  )
  select jsonb_build_object(
    'homes', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'short_id', home.short_id, 'slug', home.slug, 'listing_type', home.listing_type,
          'property_type', home.property_type, 'title', home.title, 'bhk', home.bhk, 'bathrooms', home.bathrooms,
          'area_sqft', home.area_sqft, 'price', home.price, 'locality', home.locality, 'city', home.city,
          'label', public.listing_label(home.price, home.listing_type, home.featured),
          'published_at', home.published_at, 'cover_path', cover.storage_path, 'cover_alt', cover.alt_text
        )
        order by home.published_at desc nulls last, home.short_id
      )
      from (
        select listing.*
        from public.properties as listing
        where listing.owner_id = (select builder_row.user_id from found as builder_row) and listing.status = 'approved'
        order by listing.published_at desc nulls last, listing.short_id
        limit 6
      ) as home
      left join lateral (
        select media.storage_path, media.alt_text
        from public.listing_media as media
        where media.listing_id = home.id and media.is_cover
        limit 1
      ) as cover on true
    ), '[]'::jsonb),
    'projects', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'slug', project.slug, 'name', project.name, 'project_status', project.project_status,
          'offer_type', project.offer_type, 'sale_type', project.sale_type, 'price', project.price, 'price_type', project.price_type,
          'bhk_options', project.bhk_options, 'locality', project.locality, 'images', project.images[1:1],
          'featured', project.featured, 'builders', jsonb_build_object('id', found.id, 'name', found.name)
        )
        order by project.featured desc, project.created_at desc, project.slug
      )
      from (
        select live.*
        from public.projects as live
        where live.builder_id = (select builder_row.id from found as builder_row)
          and live.moderation = 'approved' and live.published
        order by live.featured desc, live.created_at desc, live.slug
        limit 6
      ) as project
      cross join found
    ), '[]'::jsonb)
  )
$$;

create or replace function public.agent_listings(p_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with agent as (
    select builder.id, builder.user_id, builder.name
    from public.builders as builder
    where builder.id = p_id and builder.kind = 'agent' and builder.active
  )
  select jsonb_build_object(
    'homes', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'short_id', home.short_id, 'slug', home.slug, 'listing_type', home.listing_type,
          'property_type', home.property_type, 'title', home.title, 'bhk', home.bhk, 'bathrooms', home.bathrooms,
          'area_sqft', home.area_sqft, 'price', home.price, 'locality', home.locality, 'city', home.city,
          'label', public.listing_label(home.price, home.listing_type, home.featured),
          'published_at', home.published_at, 'cover_path', cover.storage_path, 'cover_alt', cover.alt_text
        )
        order by home.published_at desc nulls last, home.short_id
      )
      from (
        select listing.*
        from public.properties as listing
        where listing.owner_id = (select agent.user_id from agent) and listing.status = 'approved'
        order by listing.published_at desc nulls last, listing.short_id
        limit 6
      ) as home
      left join lateral (
        select media.storage_path, media.alt_text
        from public.listing_media as media
        where media.listing_id = home.id and media.is_cover
        limit 1
      ) as cover on true
    ), '[]'::jsonb),
    'projects', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'slug', project.slug, 'name', project.name, 'project_status', project.project_status,
          'offer_type', project.offer_type, 'sale_type', project.sale_type, 'price', project.price, 'price_type', project.price_type,
          'bhk_options', project.bhk_options, 'locality', project.locality, 'images', project.images[1:1],
          'featured', project.featured, 'builders', jsonb_build_object('id', agent.id, 'name', agent.name)
        )
        order by project.featured desc, project.created_at desc, project.slug
      )
      from (
        select live.*
        from public.projects as live
        where live.builder_id = (select agent_row.id from agent as agent_row)
          and live.moderation = 'approved' and live.published
        order by live.featured desc, live.created_at desc, live.slug
        limit 6
      ) as project
      cross join agent
    ), '[]'::jsonb)
  )
$$;

-- The list takes one more argument, so it is dropped and made again. A caller that names p_limit and p_city
-- gets what it got before.
drop function public.live_project_list(integer, text);

create function public.live_project_list(
  p_limit integer default 60,
  p_city text default null,
  p_market text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_market is not null and p_market not in ('new', 'resale_rent') then
    raise exception 'projects.invalid_market' using errcode = '22023';
  end if;
  return (
    select coalesce(
      jsonb_agg(
        jsonb_build_object(
          'slug', live.slug, 'name', live.name, 'project_status', live.project_status,
          'offer_type', live.offer_type, 'sale_type', live.sale_type, 'price', live.price,
          'price_type', live.price_type, 'bhk_options', live.bhk_options, 'locality', live.locality,
          'city', live.city, 'images', live.images, 'featured', live.featured,
          'builders', jsonb_build_object('id', live.builder_id, 'name', live.builder_name)
        )
        order by live.featured desc, live.created_at desc
      ),
      '[]'::jsonb
    )
    from (
      select project.slug, project.name, project.project_status, project.offer_type, project.sale_type,
        project.price, project.price_type, project.bhk_options, project.locality, project.city, project.images,
        project.featured, project.created_at, project.builder_id, builder.name as builder_name
      from public.projects as project
      join public.builders as builder on builder.id = project.builder_id and builder.active
      where project.moderation = 'approved' and project.published
        and (public.city_key(p_city) is null or public.city_key(project.city) = public.city_key(p_city))
        -- Resale and rent is a rent project or a resale; new is every other one. Narrowed before the limit.
        and (p_market is null or (p_market = 'resale_rent')
          = (project.offer_type is not distinct from 'rent' or project.sale_type is not distinct from 'resale'))
      order by project.featured desc, project.created_at desc
      limit least(greatest(coalesce(p_limit, 60), 1), 120)
    ) as live
  );
end;
$$;

revoke execute on function public.live_project_list(integer, text, text) from public, anon;
grant execute on function public.live_project_list(integer, text, text) to authenticated, service_role;

-- The admin's list returns two more columns, so it is dropped and made again.
drop function public.admin_project_overview();

create function public.admin_project_overview()
returns table (
  id uuid,
  name text,
  slug text,
  locality text,
  price bigint,
  price_type text,
  offer_type text,
  sale_type text,
  cover text,
  moderation text,
  published boolean,
  featured boolean,
  featured_from date,
  featured_until date,
  builder_id uuid,
  builder_name text,
  leads bigint,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (select public.is_super_admin()) then
    raise exception 'project.not_allowed' using errcode = '42501';
  end if;
  return query
  select
    project.id,
    project.name,
    project.slug,
    project.locality,
    project.price,
    project.price_type,
    project.offer_type,
    project.sale_type,
    project.images[1],
    project.moderation,
    project.published,
    project.featured,
    project.featured_from,
    project.featured_until,
    project.builder_id,
    builder.name,
    (select count(*) from public.project_leads as lead where lead.project_id = project.id),
    project.created_at
  from public.projects as project
  join public.builders as builder on builder.id = project.builder_id
  order by project.created_at desc, project.id;
end;
$$;

revoke execute on function public.admin_project_overview() from public, anon, authenticated;
grant execute on function public.admin_project_overview() to authenticated, service_role;
