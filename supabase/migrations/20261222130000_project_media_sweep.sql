-- F04 follow-up: two things builder drafts (ADR-252) left open (builder posting plan, PR 3; ADR-254).
--
--   1. A deleted project (a deleted or expired draft, or one the admin deleted) left its pictures, floor plans and
--      brochure in the public `project-media` bucket, because SQL cannot delete files and the hourly media sweep did
--      not cover that bucket. `orphan_project_files()` lists them for the sweep, which removes them through the
--      storage service, as `orphan_listing_photos()` and `orphan_blog_files()` do.
--   2. `builder_insights()` (the builder's own project count) and `admin_builder_overview()` (projects per builder)
--      counted drafts. A draft has not been sent, so neither counts it. Both are replaced whole; only the draft
--      condition is new, and their arguments and grants are unchanged.
-- Rollback note: supabase/rollbacks/20261222130000.sql (reviewed, never run automatically). No row is changed. A file
-- the sweep has already removed cannot be brought back.

-- A file is listed only when all of these hold: it sits at `<uuid>/...` in project-media, no project has that id, no
-- project or unit names it, and it is old enough. The system only.
create function public.orphan_project_files(
  p_older_than_hours integer default 24,
  p_limit integer default 500
)
returns table (name text)
language sql
stable
security definer
set search_path = ''
as $$
  select o.name
  from storage.objects o
  where o.bucket_id = 'project-media'
    and o.name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/'
    and o.created_at < now() - make_interval(hours => greatest(p_older_than_hours, 0))
    and not exists (
      select 1 from public.projects as project where project.id::text = split_part(o.name, '/', 1)
    )
    and not exists (
      select 1 from public.projects as other
      where o.name = any (other.images || other.floor_plans || other.elevations || other.plot_images)
        or o.name = other.brochure_path
    )
    and not exists (select 1 from public.project_units as unit where unit.floor_plan_path = o.name)
  order by o.created_at, o.name
  limit least(greatest(p_limit, 0), 1000)
$$;

revoke execute on function public.orphan_project_files(integer, integer) from public, anon, authenticated;
grant execute on function public.orphan_project_files(integer, integer) to service_role;

create or replace function public.builder_insights(
  p_from date,
  p_to date,
  p_project uuid default null
)
returns table (
  projects bigint,
  active_projects bigint,
  total_units bigint,
  available_units bigint,
  sold_units bigint,
  views bigint,
  visitors bigint,
  shortlists bigint,
  comparisons bigint,
  brochures bigint,
  calls bigint,
  whatsapp bigint,
  enquiries bigint,
  leads bigint,
  site_visits bigint
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  own_builder uuid := (select public.current_builder_id());
  own_projects uuid[];
  window_start timestamptz;
  window_end timestamptz;
begin
  if own_builder is null then
    raise exception 'insights.not_allowed' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 365 then
    raise exception 'insights.bad_range' using errcode = '22023';
  end if;
  window_start := p_from::timestamp at time zone 'Asia/Kolkata';
  window_end := (p_to + 1)::timestamp at time zone 'Asia/Kolkata';

  -- `my_projects()` is the builder's own list: the table itself is not open to a client for reading.
  -- A draft has not been sent: it is not part of the portfolio (ADR-254).
  select coalesce(array_agg(project.id), '{}') into own_projects
  from public.my_projects() as project
  where (p_project is null or project.id = p_project) and project.moderation <> 'draft';

  return query
  select
    portfolio.projects,
    portfolio.active_projects,
    stock.total_units,
    stock.available_units,
    stock.sold_units,
    activity.views,
    activity.visitors,
    activity.shortlists,
    activity.comparisons,
    activity.brochures,
    activity.calls,
    activity.whatsapp,
    response.enquiries,
    response.leads,
    response.site_visits
  from (
    select
      count(*) as projects,
      count(*) filter (where project.moderation = 'approved' and project.published) as active_projects
    from public.my_projects() as project
    where project.id = any (own_projects)
  ) as portfolio
  cross join (
    select
      count(*) as total_units,
      count(*) filter (where unit.status = 'available') as available_units,
      count(*) filter (where unit.status = 'sold') as sold_units
    from public.project_units as unit
    where unit.project_id = any (own_projects)
  ) as stock
  cross join (
    select
      count(*) filter (where event.event_type = 'view') as views,
      count(distinct event.visitor_hash) filter (where event.event_type = 'view') as visitors,
      count(*) filter (where event.event_type = 'shortlist') as shortlists,
      count(*) filter (where event.event_type = 'compare') as comparisons,
      count(*) filter (where event.event_type = 'brochure') as brochures,
      count(*) filter (where event.event_type = 'call') as calls,
      count(*) filter (where event.event_type = 'whatsapp') as whatsapp
    from public.project_events as event
    where event.project_id = any (own_projects)
      and event.created_at >= window_start
      and event.created_at < window_end
  ) as activity
  cross join (
    select
      count(*) filter (where lead.kind = 'enquiry') as enquiries,
      count(*) as leads,
      count(*) filter (where lead.kind = 'site_visit') as site_visits
    from public.project_leads as lead
    where lead.project_id = any (own_projects)
      and lead.created_at >= window_start
      and lead.created_at < window_end
  ) as response;
end;
$$;

create or replace function public.admin_builder_overview()
returns table (
  active boolean,
  contact_person text,
  description text,
  email text,
  established_year smallint,
  id uuid,
  invited_at timestamptz,
  kind text,
  last_sign_in_at timestamptz,
  leads bigint,
  logo_path text,
  logo_url text,
  name text,
  phone text,
  projects bigint,
  projects_delivered integer,
  tagline text,
  website text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (select public.is_super_admin()) then
    raise exception 'builder.not_allowed' using errcode = '42501';
  end if;
  return query
  select
    builder.active,
    builder.contact_person,
    builder.description,
    builder.email,
    builder.established_year,
    builder.id,
    builder.invited_at,
    builder.kind,
    account.last_sign_in_at,
    (
      select count(*) from public.project_leads as lead
      join public.projects as project on project.id = lead.project_id
      where project.builder_id = builder.id
    ),
    builder.logo_path,
    builder.logo_url,
    builder.name,
    builder.phone,
    (
      select count(*) from public.projects as project
      where project.builder_id = builder.id and project.moderation <> 'draft'
    ),
    builder.projects_delivered,
    builder.tagline,
    builder.website
  from public.builders as builder
  left join auth.users as account on account.id = builder.user_id
  order by builder.created_at desc, builder.id;
end;
$$;
