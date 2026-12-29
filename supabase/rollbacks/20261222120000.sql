-- Rollback for 20261222120000_project_rera_status.sql (ADR-253). Reviewed, never run automatically: a person runs
-- it, by hand, against the project that needs it, after the app no longer reads or writes `rera_status`.
--
-- It refuses to run while a project is `applied`: without the third state such a project would claim RERA applies and
-- have no number, which the old rules do not accept. Give each its number or its reason first
-- (`select id, slug from public.projects where rera_status = 'applied';`). `rera_applicable` was kept in step, so
-- nothing else is lost (the application dates and the marks for the admin go with their columns).

do $$
begin
  if exists (select 1 from public.projects where rera_status = 'applied') then
    raise exception 'projects waiting for a RERA number exist: give each a number or a reason before rolling back';
  end if;
end;
$$;

drop function public.admin_rera_follow_ups();
drop function public.review_rera_number(uuid, text);
drop trigger projects_audit_rera on public.projects;
drop function public.audit_project_rera();
drop trigger projects_a_rera_sync on public.projects;
drop function public.projects_rera_sync();

create or replace function public.project_form_gaps(p_row jsonb)
returns text[]
language sql
stable
set search_path = ''
as $$
  select array_remove(array[
    case when candidate.project_type is null then 'project_type' end,
    case when candidate.property_type is null then 'property_type' end,
    case when candidate.project_type = 'commercial' and candidate.offer_type is null then 'offer_type' end,
    case when candidate.project_status is null then 'project_status' end,
    case when candidate.project_status in ('new_launch', 'under_construction')
      and candidate.possession_date is null then 'possession_date' end,
    case when candidate.price is null then 'price' end,
    case when candidate.price_type is null then 'price_type' end,
    case when (candidate.property_type = 'plot' or candidate.project_type = 'commercial')
      and candidate.area_min_sqft is null then 'area' end,
    case when candidate.property_type = 'plot' and candidate.plot_status is null then 'plot_status' end,
    case when candidate.property_type = 'villa' and candidate.villa_type is null then 'villa_type' end,
    case when candidate.rera_applicable
      and (candidate.rera_number is null or btrim(candidate.rera_number) = '') then 'rera_number' end,
    case when not candidate.rera_applicable and candidate.rera_not_applicable_reason is null then 'rera_reason' end
  ], null)
  from jsonb_populate_record(null::public.projects, p_row) as candidate
$$;

create or replace function public.guard_project_form()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  is_system constant boolean := current_user in ('postgres', 'supabase_admin', 'service_role');
  gaps text[];
begin
  if is_system then
    return new;
  end if;
  if not ((select public.is_super_admin()) or (select public.current_builder_id()) is not null) then
    return new;
  end if;
  -- A draft is saved as it stands; the whole form is asked when it is sent (submit_project).
  if new.moderation = 'draft' then
    return new;
  end if;
  if tg_op = 'UPDATE' and (
    new.project_type, new.property_type, new.offer_type, new.project_status, new.price, new.price_type,
    new.area_min_sqft, new.area_max_sqft, new.possession_date, new.rera_applicable, new.rera_number,
    new.rera_not_applicable_reason, new.plot_status, new.villa_type, new.security_deposit,
    new.maintenance_per_month
  ) is not distinct from (
    old.project_type, old.property_type, old.offer_type, old.project_status, old.price, old.price_type,
    old.area_min_sqft, old.area_max_sqft, old.possession_date, old.rera_applicable, old.rera_number,
    old.rera_not_applicable_reason, old.plot_status, old.villa_type, old.security_deposit,
    old.maintenance_per_month
  ) then
    return new;
  end if;
  gaps := public.project_form_gaps(to_jsonb(new));
  if gaps && array['project_type', 'property_type', 'project_status', 'price', 'price_type'] then
    raise exception 'projects.form_incomplete' using errcode = '23514';
  end if;
  if 'plot_status' = any (gaps) then
    raise exception 'projects.plot_status_required' using errcode = '23514';
  end if;
  if 'villa_type' = any (gaps) then
    raise exception 'projects.villa_type_required' using errcode = '23514';
  end if;
  if 'rera_number' = any (gaps) then
    raise exception 'projects.rera_number_required' using errcode = '23514';
  end if;
  if 'rera_reason' = any (gaps) then
    raise exception 'projects.rera_reason_required' using errcode = '23514';
  end if;
  return new;
end;
$$;

create or replace function public.guard_projects()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  is_system constant boolean := current_user in ('postgres', 'supabase_admin', 'service_role');
  is_admin boolean := false;
begin
  if not is_system then
    is_admin := (select public.is_super_admin());
  end if;

  if tg_op = 'INSERT' then
    if not is_system and (
      new.moderation not in ('draft', 'pending')
      or new.published
      or new.featured
      or new.rejection_reason is not null
      or new.moderated_by is not null
      or new.moderated_at is not null
      or (new.form_id is not null and not is_admin)
    ) then
      raise exception 'projects.initial_values';
    end if;
    if not (is_system or is_admin) and new.builder_id is distinct from (select public.current_builder_id()) then
      raise exception 'projects.builder_mismatch';
    end if;
    return new;
  end if;

  if not (is_system or is_admin) then
    if new.builder_id is distinct from old.builder_id then
      raise exception 'projects.builder_immutable';
    end if;
    if new.form_id is distinct from old.form_id then
      raise exception 'projects.form_admin_only';
    end if;
    -- A published address does not move once the project has been moderated.
    if new.slug is distinct from old.slug and old.moderated_at is not null then
      raise exception 'projects.slug_locked';
    end if;
  end if;

  if not is_system and (new.moderation, new.published, new.featured, new.rejection_reason,
      new.moderated_by, new.moderated_at)
    is distinct from
     (old.moderation, old.published, old.featured, old.rejection_reason,
      old.moderated_by, old.moderated_at)
  then
    raise exception 'projects.moderation_system_only';
  end if;

  -- BR-41: a builder's edit sends the project back to review, and hides it until it is approved again. A draft has
  -- not been sent yet: its edits leave it a draft.
  if not (is_system or is_admin)
    and old.moderation <> 'draft'
    and (to_jsonb(new) - array['updated_at', 'moderation', 'location', 'rejection_reason'])
      is distinct from
        (to_jsonb(old) - array['updated_at', 'moderation', 'location', 'rejection_reason'])
  then
    new.moderation := 'pending';
    new.rejection_reason := null;
  end if;
  return new;
end;
$$;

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
      'contact_phone', project.contact_phone, 'locality', project.locality, 'city', project.city,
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

create or replace function public.live_builder_projects(p_builder uuid, p_limit integer default 10)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'projects', coalesce((
      select jsonb_agg(to_jsonb(newest) order by newest.created_at desc)
      from (
        select project.slug, project.name, project.project_status, project.locality, project.possession_date,
          project.rera_applicable, project.rera_number, project.created_at
        from public.projects as project
        where project.builder_id = builder.id and project.moderation = 'approved' and project.published
        order by project.created_at desc
        limit least(greatest(coalesce(p_limit, 10), 1), 50)
      ) as newest
    ), '[]'::jsonb),
    'project_count', (
      select count(*) from public.projects as project
      where project.builder_id = builder.id and project.moderation = 'approved' and project.published
    ),
    'first_project_at', (
      select min(project.created_at) from public.projects as project
      where project.builder_id = builder.id and project.moderation = 'approved' and project.published
    )
  )
  from public.builders as builder
  where builder.id = p_builder and builder.active
$$;

alter table public.projects
  drop column rera_status,
  drop column rera_applied_on,
  drop column rera_number_added_at;
