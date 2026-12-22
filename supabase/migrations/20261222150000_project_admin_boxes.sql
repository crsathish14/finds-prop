-- F04 follow-up: the Admin step of the project steps saves on its own (builder posting plan, PR 5 follow-up). The page
-- title and the meta description (the "Admin" step's boxes) are written by the admin only. The enquiry form
-- (`form_id`, guard `projects.form_admin_only`) and the price trends (`save_project_price_trends`, super admin only)
-- already were; the two text boxes were not: any builder could write them straight to the table. Nothing in the
-- builder's own flow writes them, and a builder's edit that leaves them as they are is still accepted.
--
-- Rules, added to `guard_projects` (the version of 20261222120000, otherwise unchanged):
--   1. A builder cannot give a new project a page title or a meta description (`projects.initial_values`).
--   2. A builder cannot change either on an existing project (`projects.seo_admin_only`).
-- The admin and the system are not limited, as for the form link. The page address (`slug`) is not limited here: the
-- builder's own steps make it from the name and city, so only the admin's action is the admin's alone for it (and it
-- stays locked for a builder once the project has been moderated, and unique, as before).
-- Rollback note: supabase/rollbacks/20261222150000.sql (reviewed, never run automatically). Nothing here changes a row.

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
      or ((new.seo_title is not null or new.seo_description is not null) and not is_admin)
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
    -- The page title and the meta description belong to the Admin step.
    if new.seo_title is distinct from old.seo_title or new.seo_description is distinct from old.seo_description then
      raise exception 'projects.seo_admin_only';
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
