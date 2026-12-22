-- Rollback for 20261222130000_project_media_sweep.sql (ADR-254). Reviewed, never run automatically: a person runs
-- it, by hand, after the app no longer calls `orphan_project_files`. It puts the two counts back to their earlier
-- bodies (20261109120000_builder_insights.sql, 20261125120000_builder_spotlight_fields.sql). No row is touched; a file
-- the sweep removed stays removed.

drop function public.orphan_project_files(integer, integer);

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
  select coalesce(array_agg(project.id), '{}') into own_projects
  from public.my_projects() as project
  where p_project is null or project.id = p_project;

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
    (select count(*) from public.projects as project where project.builder_id = builder.id),
    builder.projects_delivered,
    builder.tagline,
    builder.website
  from public.builders as builder
  left join auth.users as account on account.id = builder.user_id
  order by builder.created_at desc, builder.id;
end;
$$;
