-- Projects in the homepage rows "Featured homes" and "Newest on findsprop" (owner request, 3 Dec 2026, ADR-232).
-- home_properties() gives only homes; projects reached the home page only as developer cards (home_developers()). The two rows now
-- mix in projects, so this adds home_projects(p_kind, p_city), the twin of home_properties() for projects:
--   'featured'  the approved, published projects of active builders and agents that carry the Featured flag (set by the admin,
--               for a paid period, with its dates: migration 20261127110000), newest first, at most 6;
--   'newest'    the newest approved, published projects of active builders and agents, at most 8.
-- Both can be narrowed to one city (the header's city), as home_properties() and home_developers() are. A project has no
-- separate approval date, so "newest" is the date it was created.
-- Like home_properties(), it is a small fixed set the home page shows to everybody, so visitors who are not signed in may run it
-- (it is not a list the login wall, ADR-171, closes); it gives only what a project card draws (name, developer's name, place,
-- price, sizes, first picture, status, flags) and never a phone, an email or the owner's account. An unknown kind is an error.
-- Rollback note: nothing here is destructive. Fix forward with a new migration (drop the function if needed).

create function public.home_projects(p_kind text, p_city text default null)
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
