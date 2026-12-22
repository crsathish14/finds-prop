-- RERA gets a third state: applied, number not yet issued (builder posting plan, PR 2, section 7; ADR-253; the owner
-- approved it on 19 Dec 2026). EXPAND only: `rera_applicable` stays, kept in step by a trigger, so the app that is
-- running during a rollout keeps working. It is dropped by a later migration once production has this one.
--
--   1. `rera_status`: registered (number required, as before), applied (no number; an optional application date) or
--      not_applicable (public reason required, as before). Backfilled from `rera_applicable`, which stays true for
--      `applied`: RERA does apply, so nothing that still reads the old column says "not applicable".
--   2. `projects_a_rera_sync` fills whichever of the two columns a writer did not give.
--   3. One change skips re-approval (owner decision 11): an approved `applied` project whose builder makes it
--      `registered` with a number that matches the pattern, and changes nothing else, stays approved.
--      `rera_number_added_at` marks it for the admin, who marks it checked or sends it back to pending
--      (`review_rera_number`). `admin_rera_follow_ups()` lists those and the ones still waiting for a number.
--   4. `project_form_gaps`, `guard_project_form`, `public_project` and `live_builder_projects` read the new state.
-- Rollback note: supabase/rollbacks/20261222120000.sql (reviewed, never run automatically).

alter table public.projects
  add column rera_status text not null default 'not_applicable',
  add column rera_applied_on date,
  add column rera_number_added_at timestamptz;

-- The backfill is not an edit: `updated_at` (the age of a draft, the sitemap) stays as it was.
alter table public.projects disable trigger projects_updated_at;
update public.projects set rera_status = 'registered' where rera_applicable;
alter table public.projects enable trigger projects_updated_at;

alter table public.projects
  add constraint projects_rera_status_known check (rera_status in ('registered', 'applied', 'not_applicable')),
  add constraint projects_rera_status_fits check (rera_applicable = (rera_status <> 'not_applicable')),
  add constraint projects_rera_applied_number check (rera_status <> 'applied' or rera_number is null),
  add constraint projects_rera_applied_date check (rera_applied_on is null or rera_status = 'applied');

comment on column public.projects.rera_status is
  'registered, applied (number not yet issued) or not_applicable (ADR-253). rera_applicable follows it.';
comment on column public.projects.rera_number_added_at is
  'When a builder added the RERA number to an approved project without a new review; null once the admin checked it.';

-- The status is public like the number; the builder and the admin write it and the application date.
grant select (rera_status) on table public.projects to anon, authenticated;
grant insert (rera_status, rera_applied_on) on table public.projects to authenticated;
grant update (rera_status, rera_applied_on) on table public.projects to authenticated;

-- Fires first (trigger names sort in firing order), so every guard sees both columns agreeing. A writer that knows
-- only `rera_applicable` (the app before this change, the seed) still works.
create function public.projects_rera_sync()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.rera_status = 'not_applicable' and new.rera_applicable then
      new.rera_status := 'registered';
    end if;
  elsif new.rera_status is not distinct from old.rera_status then
    if new.rera_applicable is distinct from old.rera_applicable then
      new.rera_status := case when new.rera_applicable then 'registered' else 'not_applicable' end;
    elsif new.rera_status = 'applied' and new.rera_number is not null and old.rera_number is null then
      new.rera_status := 'registered';
    end if;
  end if;
  new.rera_applicable := new.rera_status <> 'not_applicable';
  if new.rera_status <> 'applied' then
    new.rera_applied_on := null;
  end if;
  if new.rera_status <> 'registered' then
    new.rera_number_added_at := null;
  end if;
  return new;
end;
$$;

revoke execute on function public.projects_rera_sync() from public, anon, authenticated;

create trigger projects_a_rera_sync
  before insert or update on public.projects
  for each row execute function public.projects_rera_sync();

-- What a project must give before it is sent: an `applied` project needs no number and no reason.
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
    case when candidate.rera_status = 'registered'
      and (candidate.rera_number is null or btrim(candidate.rera_number) = '') then 'rera_number' end,
    case when candidate.rera_status = 'not_applicable'
      and candidate.rera_not_applicable_reason is null then 'rera_reason' end
  ], null)
  from jsonb_populate_record(null::public.projects, p_row) as candidate
$$;

-- The form guard of 20261221120000; a change of state alone is checked too.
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
    new.area_min_sqft, new.area_max_sqft, new.possession_date, new.rera_status, new.rera_number,
    new.rera_not_applicable_reason, new.plot_status, new.villa_type, new.security_deposit,
    new.maintenance_per_month
  ) is not distinct from (
    old.project_type, old.property_type, old.offer_type, old.project_status, old.price, old.price_type,
    old.area_min_sqft, old.area_max_sqft, old.possession_date, old.rera_status, old.rera_number,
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

-- The guard of 20261221120000, with the one change that does not send a live project back to review.
-- The pattern is the app's RERA_NUMBER_PATTERN (project-editor/constants.ts); it catches typos, not a made-up number.
create or replace function public.guard_projects()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  is_system constant boolean := current_user in ('postgres', 'supabase_admin', 'service_role');
  is_admin boolean := false;
  -- What adding a RERA number changes; everything else must be as it was.
  rera_keys constant text[] := array[
    'updated_at', 'moderation', 'location', 'rejection_reason', 'rera_status', 'rera_applicable', 'rera_number',
    'rera_applied_on', 'rera_number_added_at'
  ];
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

  -- ADR-253: the number that was awaited, and nothing else. The project stays approved and the admin is told.
  if not (is_system or is_admin)
    and old.moderation = 'approved'
    and old.rera_status = 'applied'
    and new.rera_status = 'registered'
    and new.rera_number ~* '^TN[A-Z]*/[0-9]+/(Layout|Building|BLG)/[0-9]+/(19|20)[0-9]{2}$'
    and (to_jsonb(new) - rera_keys) is not distinct from (to_jsonb(old) - rera_keys)
  then
    new.rera_number_added_at := now();
    return new;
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
    -- The whole project is reviewed again, the number with it.
    new.rera_number_added_at := null;
  end if;
  return new;
end;
$$;

-- The public reads give the state too. Everything else in them is as it was (20261212150000, 20261124160000); the
-- grants stay with a replaced function.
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
          project.rera_status, project.rera_number, project.created_at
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

-- A builder's number added without a new review is recorded (the audit log never holds the number itself).
create function public.audit_project_rera()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.audit_write('project.rera_number_added', 'project', new.id::text, '{}'::jsonb);
  return null;
end;
$$;

revoke execute on function public.audit_project_rera() from public, anon, authenticated;

create trigger projects_audit_rera
  after update on public.projects
  for each row
  when (old.rera_number_added_at is null and new.rera_number_added_at is not null)
  execute function public.audit_project_rera();

-- The admin's two lists: numbers added without a review (to check), and projects still waiting for a number (to
-- chase). Drafts are the builder's own work and are not chased.
create function public.admin_rera_follow_ups()
returns table (
  id uuid,
  name text,
  slug text,
  builder_name text,
  moderation text,
  rera_status text,
  rera_number text,
  rera_applied_on date,
  rera_number_added_at timestamptz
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
    builder.name,
    project.moderation,
    project.rera_status,
    project.rera_number,
    project.rera_applied_on,
    project.rera_number_added_at
  from public.projects as project
  join public.builders as builder on builder.id = project.builder_id
  where project.rera_number_added_at is not null
    or (project.rera_status = 'applied' and project.moderation <> 'draft')
  order by project.rera_number_added_at, project.rera_applied_on, project.created_at, project.id;
end;
$$;

-- The admin's answer to an added number: `checked` clears the mark; `send_back` puts the project in pending, off the
-- site until it is approved again. Returns the slug. Errors (message, code): project.not_allowed 42501,
-- project.bad_action 22023, project.not_found P0002, project.not_reviewable 55000 (nothing to check).
create function public.review_rera_number(p_project uuid, p_action text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  target public.projects%rowtype;
begin
  if (select auth.uid()) is null or not (select public.is_super_admin()) then
    raise exception 'project.not_allowed' using errcode = '42501';
  end if;
  if p_action is null or p_action not in ('checked', 'send_back') then
    raise exception 'project.bad_action' using errcode = '22023';
  end if;
  select * into target from public.projects as project where project.id = p_project for update;
  if not found then
    raise exception 'project.not_found' using errcode = 'P0002';
  end if;
  if target.rera_number_added_at is null or (p_action = 'send_back' and target.moderation <> 'approved') then
    raise exception 'project.not_reviewable' using errcode = '55000';
  end if;
  if p_action = 'checked' then
    update public.projects as project set rera_number_added_at = null where project.id = p_project;
    perform public.audit_write('project.rera_number_checked', 'project', p_project::text, '{}'::jsonb);
  else
    update public.projects as project
    set moderation = 'pending', rera_number_added_at = null
    where project.id = p_project;
  end if;
  return target.slug;
end;
$$;

revoke execute on function public.admin_rera_follow_ups() from public, anon, authenticated;
revoke execute on function public.review_rera_number(uuid, text) from public, anon, authenticated;
grant execute on function public.admin_rera_follow_ups() to authenticated, service_role;
grant execute on function public.review_rera_number(uuid, text) to authenticated, service_role;
