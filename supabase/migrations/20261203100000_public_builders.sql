-- The builder's own public page (owner request, 3 Dec 2026), the twin of the agent's page (migrations 20261126160000 and
-- 20261127100000). A builder is a builders row with kind = 'builder'; the agent functions answer only kind = 'agent', so a
-- builder had no page. Three functions, each returning only safe fields:
--   public_builders(p_id)   one active builder's page facts: name, tagline, description, picture paths, website, year started,
--                           projects delivered, how many live listings they have (approved homes they own plus approved,
--                           published projects) and their commonest localities. The phone and the email are never part of it.
--                           An id that is no active builder (an agent, a builder switched off, anything else) gives [].
--   builder_listings(p_id)  at most six newest approved homes they own and six approved, published projects (featured first,
--                           then newest), each with only what a card draws. A small fixed set for one builder, like the
--                           agent's page, so it is not a list the login wall (ADR-171) closes. An id that is no active
--                           builder gives empty lists.
--   builder_contact(p_id)   the builder's phone, for a signed-in caller with a verified phone only (the same rule as an
--                           enquiry and as agent_contact). The number is never in a page; the visitor asks for it.
-- Rollback note: nothing here is destructive. Fix forward with a new migration (drop the three functions if needed).

create or replace function public.public_builders(p_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', found.id, 'name', found.name, 'tagline', found.tagline, 'description', found.description,
        'logo_path', found.logo_path, 'logo_url', found.logo_url, 'website', found.website,
        'established_year', found.established_year, 'projects_delivered', found.projects_delivered,
        'listing_count',
          (select count(*) from public.properties as home
           where home.owner_id = found.user_id and home.status = 'approved')
          + (select count(*) from public.projects as project
             where project.builder_id = found.id and project.moderation = 'approved' and project.published),
        'localities', coalesce((
          select jsonb_agg(top.locality order by top.places desc, top.locality)
          from (
            select place.locality, count(*) as places
            from (
              select home.locality
              from public.properties as home
              where home.owner_id = found.user_id and home.status = 'approved' and home.locality is not null
              union all
              select project.locality
              from public.projects as project
              where project.builder_id = found.id and project.moderation = 'approved' and project.published
                and project.locality is not null
            ) as place
            group by place.locality
            order by count(*) desc, place.locality
            limit 4
          ) as top
        ), '[]'::jsonb)
      )
    ),
    '[]'::jsonb
  )
  from (
    select builder.id, builder.user_id, builder.name, builder.tagline, builder.description, builder.logo_path,
      builder.logo_url, builder.website, builder.established_year, builder.projects_delivered
    from public.builders as builder
    where builder.id = p_id and builder.kind = 'builder' and builder.active
  ) as found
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
          'offer_type', project.offer_type, 'price', project.price, 'price_type', project.price_type,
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

-- The builder's phone: a caller who is signed in with a verified phone, and an active builder. Anyone else gets an error
-- (42501), never the number. The number is read here and returned, not stored in any page.
create or replace function public.builder_contact(p_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  found_phone text;
begin
  if (select auth.uid()) is null or not (select public.has_verified_phone()) then
    raise exception 'builder_contact.not_allowed' using errcode = '42501';
  end if;
  select builder.phone into found_phone
  from public.builders as builder
  where builder.id = p_id and builder.kind = 'builder' and builder.active;
  return found_phone;
end;
$$;

revoke execute on function public.public_builders(uuid) from public;
revoke execute on function public.builder_listings(uuid) from public;
revoke execute on function public.builder_contact(uuid) from public, anon;
grant execute on function public.public_builders(uuid) to anon, authenticated, service_role;
grant execute on function public.builder_listings(uuid) to anon, authenticated, service_role;
grant execute on function public.builder_contact(uuid) to authenticated, service_role;
