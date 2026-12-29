-- F04 follow-up: builders keep DRAFT projects (builder posting plan, PR 1; ADR-252; the owner approved the plan on
-- 19 Dec 2026). The database side of the stepped builder flow: a builder may save a half-finished project as a
-- draft and send it for approval when it is complete. Nothing in the app uses this yet (the server and the screens
-- come in later pull requests), and every existing path keeps working: the long form still inserts a `pending`
-- project and an edit of a live project still sends it back to review.
--
-- Rules (BR-40 to BR-43 stay as they were; the draft is a new first state before `pending`):
--   1. A builder, or the admin, may INSERT a project as `draft`. A draft is never published or featured and carries
--      no moderation fields, as before (`projects.initial_values` still refuses anything else). The only new grant is
--      INSERT on the `moderation` column, which the guard limits to `draft` and `pending`.
--   2. While a project is a draft, the builder's edits keep it a draft. An edit of any other project still sends it
--      back to `pending` (BR-41). Nobody but the system changes `moderation` (a builder cannot send a draft on by
--      writing the column: only `submit_project` does it).
--   3. The "required fields" guard (`guard_project_form`) does not ask a draft for the form. The same rule now lives
--      in `project_form_gaps(to_jsonb(project))`, so the guard and `submit_project` cannot disagree. Three CHECKs that demand a
--      value (offer type of a commercial project, the area range of a plot or a commercial project, possession of a
--      project that is not ready) let a DRAFT leave it empty; every other CHECK still holds for a draft.
--   4. `submit_project(project_id)`: the project's builder (or an admin) moves a draft, or a rejected project, to
--      `pending` once every required field is there. The error lists the missing fields. The status is never taken
--      from the caller.
--   5. At most `projects.max_drafts` (app_config, 2) drafts per builder, counted over drafts only. The rule is a
--      trigger on insert, so it holds however the row is written; the system (seed, migrations, service role) is not
--      limited.
--   6. `delete_stale_project_drafts()` deletes drafts untouched for 3 months. The system only; the job is armed by hand
--      (docs/runbooks/project-draft-cleanup.md). Picture files of a deleted project stay in storage.
--   7. A builder may delete their own drafts (policy `projects_delete_own_draft`); only the admin deletes any other
--      project, as before.
-- Drafts are never public: every public read already asks for `moderation = 'approved' and published` (checked, and
-- proved in the new pgTAP file). `admin_projects()` and `admin_project_overview()` list every row, drafts included, and
-- `moderate_project` refuses a draft (it reviews `pending` and `rejected` ones only), so a draft is never in the queue.
-- Rollback note: supabase/rollbacks/20261221120000.sql (reviewed, never run automatically). It refuses to run while a
-- draft exists. Nothing here changes a row that is already there.

-- 1. The cap. Same kind of setting as `listings.max_open`.
insert into public.app_config (key, value, description)
values (
  'projects.max_drafts', '2',
  'Most projects one builder may keep as drafts at the same time (ADR-252)'
)
on conflict (key) do nothing;

-- 2. Three CHECKs that demand a value: a draft may still be missing it. Each is the old rule plus one way out for a
-- draft. A value that contradicts the project (an area on an apartment, a possession date on a ready project) is
-- refused for a draft too.
alter table public.projects
  drop constraint projects_offer_type_fits,
  drop constraint projects_area_for_kind,
  drop constraint projects_possession_for_status,
  add constraint projects_offer_type_fits check (
    project_type is distinct from 'commercial' or offer_type is not null or moderation = 'draft'
  ),
  add constraint projects_area_for_kind check (
    project_type is null
    or property_type is null
    or (property_type = 'plot' or project_type = 'commercial') = (area_min_sqft is not null)
    or (moderation = 'draft' and area_min_sqft is null)
  ),
  add constraint projects_possession_for_status check (
    project_status is null
    or (project_status = 'ready_to_move') = (possession_date is null)
    or (moderation = 'draft' and possession_date is null)
  );

-- 3. What a project must give before it is sent for approval, as a list of the missing fields in the order the steps
-- ask for them (empty when it is complete). One home for the rule: `guard_project_form` (below) and `submit_project`
-- both call it. It reads only the row it is given, passed as `to_jsonb(row)` (a function that takes the table's row
-- type itself would show up in the generated types as a computed column of `projects`). Callable by signed-in
-- people because the guard runs with the caller's rights.
create function public.project_form_gaps(p_row jsonb)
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

-- The form guard of 20261128090000, with two changes: a draft is not asked for the form, and the rule comes from
-- `project_form_gaps`. The errors it raises for a portal writer are the same as before (the area, possession and offer
-- type are left to the CHECKs, as before). The system stays exempt.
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

-- 4. The guard of 20261101140100, with the draft: a builder or the admin may insert a `draft` as well as a `pending`
-- project, and a builder's edit of a draft leaves it a draft. Every other rule is as it was.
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

-- 5. The cap on drafts. The count and the setting are read with definer rights (a builder cannot read `moderation` in
-- a query, nor app_config), and a lock per builder stops two requests at the same moment from both slipping under the
-- limit. It does nothing for anyone but the builder it counts for and the admin, so it tells no one else how many
-- drafts a builder has.
create function public.assert_project_draft_room(p_builder uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  draft_limit integer;
begin
  if p_builder is null
    or not (p_builder is not distinct from (select public.current_builder_id()) or (select public.is_super_admin()))
  then
    return;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('project_drafts:' || p_builder::text, 0));
  select case when value ~ '^[0-9]{1,4}$' then value::integer end
  into draft_limit
  from public.app_config
  where key = 'projects.max_drafts';
  if (
    select count(*) from public.projects as draft
    where draft.builder_id = p_builder and draft.moderation = 'draft'
  ) >= coalesce(draft_limit, 2) then
    raise exception 'projects.draft_limit';
  end if;
end;
$$;

-- Runs with the caller's rights on purpose: only then can it tell a person from the system.
create function public.projects_draft_cap()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('postgres', 'supabase_admin', 'service_role') then
    return new;
  end if;
  if new.moderation <> 'draft' then
    return new;
  end if;
  perform public.assert_project_draft_room(new.builder_id);
  return new;
end;
$$;

-- 6. Send a draft (or a rejected project) for approval. The caller is the session: the builder who owns the project,
-- or an admin working for them. A project that is not theirs looks the same as one that does not exist. Returns the
-- project's slug.
-- Errors (message, code): project.not_allowed 42501, project.not_found P0002, project.not_submittable 55000,
-- project.incomplete 23514 (detail: the missing fields, comma separated, in the order of `project_form_gaps`).
create function public.submit_project(p_project uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller constant uuid := (select auth.uid());
  target public.projects%rowtype;
  missing text[];
begin
  if caller is null
    or not ((select public.current_builder_id()) is not null or (select public.is_super_admin()))
  then
    raise exception 'project.not_allowed' using errcode = '42501';
  end if;

  select * into target
  from public.projects as project
  where project.id = p_project
    and (project.builder_id = (select public.current_builder_id()) or (select public.is_super_admin()))
  for update;
  if not found then
    raise exception 'project.not_found' using errcode = 'P0002';
  end if;
  if target.moderation not in ('draft', 'rejected') then
    raise exception 'project.not_submittable' using errcode = '55000';
  end if;

  missing := public.project_form_gaps(to_jsonb(target));
  if cardinality(missing) > 0 then
    raise exception 'project.incomplete' using errcode = '23514', detail = array_to_string(missing, ',');
  end if;

  -- The guards treat this definer function as the system, so the move to pending is allowed; the audit trigger
  -- records it with the caller as the actor.
  update public.projects as project
  set moderation = 'pending', rejection_reason = null
  where project.id = p_project;
  return target.slug;
end;
$$;

-- 7. Stale drafts. A draft nobody has touched for 3 months is deleted (owner, 19 Dec 2026). A draft with a lead is
-- never deleted (a lead can only exist after a project was live, so this is only a safety). The picture files in the
-- project-media bucket are not touched here: SQL cannot delete files. Returns how many drafts were deleted. Each
-- deletion is in the audit log (`project.deleted`, moderation `draft`).
create function public.delete_stale_project_drafts()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  draft_keep constant interval := interval '3 months';
  gone integer;
begin
  delete from public.projects as draft
  where draft.moderation = 'draft'
    and draft.updated_at < now() - draft_keep
    and not exists (select 1 from public.project_leads as lead where lead.project_id = draft.id);
  get diagnostics gone = row_count;
  return gone;
end;
$$;

-- 8. A builder (and the admin) names the state of a project they insert, so they can insert a draft: the one new column
-- grant. The guard accepts `draft` and `pending` only; `published`, `featured`, the reason and the moderator stay without a
-- grant, and the moderation column stays without an UPDATE grant, so no client can move a project on.
grant insert (moderation) on table public.projects to authenticated;

-- A builder deletes their own draft; any other delete is still the admin's.
create policy projects_delete_own_draft on public.projects
  for delete to authenticated
  using (builder_id = (select public.current_builder_id()) and moderation = 'draft');

-- 9. Who may run what. The helpers the guards call must be callable by signed-in people (the guards run with their
-- rights); the trigger function and the cleanup are not.
revoke execute on function public.project_form_gaps(jsonb) from public, anon, authenticated;
revoke execute on function public.assert_project_draft_room(uuid) from public, anon, authenticated;
revoke execute on function public.projects_draft_cap() from public, anon, authenticated;
revoke execute on function public.submit_project(uuid) from public, anon, authenticated;
revoke execute on function public.delete_stale_project_drafts() from public, anon, authenticated;
grant execute on function public.project_form_gaps(jsonb) to authenticated, service_role;
grant execute on function public.assert_project_draft_room(uuid) to authenticated, service_role;
grant execute on function public.submit_project(uuid) to authenticated, service_role;
grant execute on function public.delete_stale_project_drafts() to service_role;

-- Fires after projects_guard (so a builder who names another builder is told so first) and before projects_guard_form
-- (trigger names sort in firing order).
create trigger projects_guard_draft_cap
  before insert on public.projects
  for each row execute function public.projects_draft_cap();
