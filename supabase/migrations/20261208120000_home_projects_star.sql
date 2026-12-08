-- A third kind for home_projects(): 'star', every Featured project, for the home page's "Star of the month" section
-- (owner decision, 8 Dec 2026, ADR-241).
-- home_projects(p_kind, p_city) (migration 20261203110000) answers 'featured' (at most 6, mixed into the "Featured homes" row) and
-- 'newest' (at most 8). The new section shows all the Featured projects, so it needs more than the 6 of the row. 'star' is the
-- same rows as 'featured' with the same city rule (approved, published, builder or agent active, the Featured flag, newest first,
-- narrowed to the header's city by city_key), at most 12 so a long list cannot flood the home page. 'featured' and 'newest' answer
-- exactly as before; an unknown kind is still the error home.invalid_kind (22023); the shape, the grants and the visitors who may
-- run it (anon included) are unchanged. Only the function body changes (same signature, so create or replace).
-- Rollback note: nothing here is destructive. Fix forward with a new migration that restores the body of 20261203110000.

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
          'offer_type', live.offer_type, 'price', live.price, 'price_type', live.price_type,
          'bhk_options', live.bhk_options, 'locality', live.locality, 'city', live.city,
          'images', live.images, 'featured', live.featured, 'created_at', live.created_at,
          'builders', jsonb_build_object('id', live.builder_id, 'name', live.builder_name)
        )
        order by live.created_at desc, live.slug
      ),
      '[]'::jsonb
    )
    from (
      select project.slug, project.name, project.project_status, project.offer_type, project.price,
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

revoke execute on function public.home_projects(text, text) from public;
grant execute on function public.home_projects(text, text) to anon, authenticated, service_role;
