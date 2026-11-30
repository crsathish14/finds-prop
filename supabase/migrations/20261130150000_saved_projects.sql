-- Saved projects (ADR-227): for a customer a project is a home, so a project can be saved like a home and the Saved
-- tab shows both in one list (owner decision, 29 Nov 2026, SAVED_AND_ENQUIRIES_PLAN.md PR 2).
-- Rules: the same as saved_properties (BR-53): a customer reads and removes only their own rows; a save needs a
-- verified phone and a project the public can see (approved and published); a project is saved once per account.
-- The account is set by the database from the session (`auth.uid()`), never sent by the browser; only `project_id`
-- may be written. The admin may read every row, as for saved homes. Deleting the account or the project removes the
-- rows.
-- Rollback note: nothing destructive. Fix forward: drop table public.saved_projects (the saved projects are lost).

create table public.saved_projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, project_id)
);

alter table public.saved_projects enable row level security;

create index saved_projects_by_project on public.saved_projects (project_id);

revoke all on table public.saved_projects from anon, authenticated;
grant select, delete on table public.saved_projects to authenticated;
grant insert (project_id) on table public.saved_projects to authenticated;

create policy saved_projects_select on public.saved_projects
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_super_admin()));

create policy saved_projects_insert on public.saved_projects
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (select public.has_verified_phone())
    and (select public.project_is_live(project_id))
  );

create policy saved_projects_delete on public.saved_projects
  for delete to authenticated
  using (user_id = (select auth.uid()));
