-- A plot project's photos are its project images (owner decision, 7 Dec 2026, ADR-239).
-- A plot has no floor plans or elevations, so its form now asks for "Plot photos" only and saves them as the project's images:
-- the gallery, the cover of its card in the home rows, in search and in the AI chat all read them. Until now the form saved
-- them in `plot_images`, which no page showed, so a plot project had no picture (two live ones on production).
--   1. Move the paths: for every plot project, the photos in `plot_images` are added after the images it has and `plot_images`
--      is emptied (up to 20, the group's limit). Only the lists of paths change; no file moves, since both lists point into
--      the same bucket and the project's own folder. Run by the database owner, so the project stays approved, published
--      and featured (the review reset in guard_projects() is for a builder's edit, not for the system).
--   2. Give `public_project()` back as it was before 20261207100000: it no longer gives `plot_images`, which nothing reads.
-- It is safe to run again: a second run finds no plot photos left to move.
-- Rollback note: nothing is dropped. To undo 1, copy the last paths of `images` back to `plot_images` for plot projects (the
-- 10 photos of each of the two live ones are the only ones); to undo 2, run the body of 20261207100000 again. Fix forward
-- with a new migration.

update public.projects
set images = (images || plot_images)[1:20], plot_images = '{}'
where property_type = 'plot' and cardinality(plot_images) > 0;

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
      'offer_type', project.offer_type, 'price', project.price, 'price_type', project.price_type,
      'security_deposit', project.security_deposit, 'maintenance_per_month', project.maintenance_per_month,
      'area_min_sqft', project.area_min_sqft, 'area_max_sqft', project.area_max_sqft,
      'bhk_options', project.bhk_options, 'land_area_acres', project.land_area_acres,
      'total_units', project.total_units, 'possession_date', project.possession_date,
      'contact_phone', project.contact_phone, 'locality', project.locality,
      'advantages', project.advantages, 'nearby', project.nearby,
      'rera_applicable', project.rera_applicable, 'rera_number', project.rera_number,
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

revoke execute on function public.public_project(text) from public;
grant execute on function public.public_project(text) to anon, authenticated, service_role;
