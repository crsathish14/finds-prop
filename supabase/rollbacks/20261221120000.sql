-- Rollback for 20261221120000_project_drafts.sql (ADR-252). Reviewed, never run automatically: a person runs it, by
-- hand, against the project that needs it, after the app no longer saves a project as a draft.
--
-- It refuses to run while a draft exists, because the old rules would not accept a draft that is missing its area,
-- its possession month or its offer type, and the old guard would not keep it a draft. Delete or send the drafts
-- first (`select id, slug, builder_id from public.projects where moderation = 'draft';`). Nothing else is lost: the
-- migration changed no row.

do $$
begin
  if exists (select 1 from public.projects where moderation = 'draft') then
    raise exception 'draft projects exist: delete or send them for approval before rolling back';
  end if;
end;
$$;

revoke insert (moderation) on table public.projects from authenticated;
drop trigger projects_guard_draft_cap on public.projects;
drop policy projects_delete_own_draft on public.projects;
drop function public.projects_draft_cap();
drop function public.delete_stale_project_drafts();
drop function public.submit_project(uuid);
drop function public.assert_project_draft_room(uuid);

-- The form guard as 20261128090000 left it (the rule written out in place of project_form_gaps).
create or replace function public.guard_project_form()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  is_system constant boolean := current_user in ('postgres', 'supabase_admin', 'service_role');
begin
  if is_system then
    return new;
  end if;
  if not ((select public.is_super_admin()) or (select public.current_builder_id()) is not null) then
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
  if new.project_type is null or new.property_type is null or new.project_status is null
     or new.price is null or new.price_type is null then
    raise exception 'projects.form_incomplete' using errcode = '23514';
  end if;
  if new.property_type = 'plot' and new.plot_status is null then
    raise exception 'projects.plot_status_required' using errcode = '23514';
  end if;
  if new.property_type = 'villa' and new.villa_type is null then
    raise exception 'projects.villa_type_required' using errcode = '23514';
  end if;
  if new.rera_applicable then
    if new.rera_number is null or btrim(new.rera_number) = '' then
      raise exception 'projects.rera_number_required' using errcode = '23514';
    end if;
  elsif new.rera_not_applicable_reason is null then
    raise exception 'projects.rera_reason_required' using errcode = '23514';
  end if;
  return new;
end;
$$;

-- The guard as 20261101140100 left it: a builder inserts `pending` only, and every edit of theirs goes back to review.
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
      new.moderation <> 'pending'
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

  -- BR-41: a builder's edit sends the project back to review, and hides it until it is approved again.
  if not (is_system or is_admin)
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

drop function public.project_form_gaps(public.projects);

alter table public.projects
  drop constraint projects_offer_type_fits,
  drop constraint projects_area_for_kind,
  drop constraint projects_possession_for_status,
  add constraint projects_offer_type_fits check (
    project_type is distinct from 'commercial' or offer_type is not null
  ),
  add constraint projects_area_for_kind check (
    project_type is null
    or property_type is null
    or (property_type = 'plot' or project_type = 'commercial') = (area_min_sqft is not null)
  ),
  add constraint projects_possession_for_status check (
    project_status is null or (project_status = 'ready_to_move') = (possession_date is null)
  );

delete from public.app_config where key = 'projects.max_drafts';
