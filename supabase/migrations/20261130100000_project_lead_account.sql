-- A project lead keeps the account that sent it (ADR-225), so the customer finds their project enquiries and site
-- visits in My enquiries and the project page can say "sent" after a refresh.
-- Rules: R-BE-03 (who is sending is taken from the server's session, never from the browser), BR-31 (a builder sees
-- the leads of their own projects, and nothing more than today: the account is not shown to them), BR-46 and BR-47
-- (a builder changes only the status).
-- 1. `project_leads.user_id`: the account, or null. Older leads keep null: nothing links them to an account safely
--    (owner decision, 29 Nov 2026: they are left out of My enquiries; a phone number is never used to match them).
--    The account being deleted clears it (the lead stays with its project, BR-44).
-- 2. Builders and the admin read the table through column grants that list every column they read today; the new
--    column is not one of them, so no signed-in role can read it directly.
-- 3. The guard trigger keeps the account fixed once stored (only clearing it, as the account's deletion does, passes).
-- 4. `submit_project_lead` gains `p_user_id` (last, default null). The old eight-argument function is replaced, not
--    overloaded, so a call with the old arguments still works and the server's call is never ambiguous. Execute stays
--    with the service role alone.
-- 5. `my_project_leads()`: the signed-in customer's own project enquiries and site visits, newest first, with the
--    project's name and page address while a visitor can still see the project. It reads only `auth.uid()`'s rows.
-- Rollback note: nothing destructive. Fix forward: drop my_project_leads(); restore the eight-argument
-- submit_project_lead from 20261106100000 and the guard from 20261101140200; grant select on project_leads to
-- authenticated again; drop the column.

alter table public.project_leads
  add column user_id uuid references auth.users (id) on delete set null;

-- The customer's own leads, newest first (My enquiries, and the project page's "already sent" check).
create index project_leads_by_user on public.project_leads (user_id, created_at desc)
  where user_id is not null;

revoke select on table public.project_leads from authenticated;
grant select (
  id, project_id, kind, name, phone, email, message, visit_date, status, visitor_hash, created_at, updated_at
) on table public.project_leads to authenticated;

-- The same guard as before, with the account kept fixed too.
create or replace function public.guard_project_leads()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.project_id is distinct from old.project_id then
    raise exception 'project_leads.project_immutable';
  end if;
  if new.user_id is distinct from old.user_id and new.user_id is not null then
    raise exception 'project_leads.immutable_columns';
  end if;
  if current_user not in ('postgres', 'supabase_admin', 'service_role')
    and not (select public.is_super_admin())
    and (new.kind, new.name, new.phone, new.email, new.message, new.visit_date, new.visitor_hash, new.created_at)
      is distinct from
       (old.kind, old.name, old.phone, old.email, old.message, old.visit_date, old.visitor_hash, old.created_at)
  then
    raise exception 'project_leads.immutable_columns';
  end if;
  return new;
end;
$$;

revoke execute on function public.guard_project_leads() from public, anon, authenticated;

drop function public.submit_project_lead(text, text, text, text, text, text, text, date);

-- Stores one lead and returns its id. The phone arrives as digits only (6 to 15), taken from the caller's verified
-- account by the server, and the account id from the server's session. A site visit needs a date from today (India
-- time) to a year ahead; an enquiry keeps no date. Empty email and message are stored as null.
create function public.submit_project_lead(
  p_slug text,
  p_kind text,
  p_name text,
  p_phone text,
  p_visitor_hash text,
  p_email text default null,
  p_message text default null,
  p_visit_date date default null,
  p_user_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  today date := (now() at time zone 'Asia/Kolkata')::date;
  target uuid;
  lead_id uuid;
begin
  if p_kind not in ('enquiry', 'site_visit') then
    raise exception 'project_lead.kind' using errcode = '22023';
  end if;
  if p_visitor_hash is null or p_visitor_hash !~ '^[0-9a-f]{40}$' then
    raise exception 'project_lead.visitor' using errcode = '22023';
  end if;
  if p_kind = 'site_visit'
    and (p_visit_date is null or p_visit_date < today or p_visit_date > today + 365) then
    raise exception 'project_lead.visit_date' using errcode = '22023';
  end if;

  target := public.public_project_id(p_slug);
  if target is null then
    raise exception 'project_lead.project_not_found' using errcode = 'P0002';
  end if;

  insert into public.project_leads (
    project_id, kind, name, phone, email, message, visit_date, visitor_hash, user_id
  )
  values (
    target,
    p_kind,
    btrim(p_name),
    p_phone,
    nullif(btrim(p_email), ''),
    nullif(btrim(p_message), ''),
    case when p_kind = 'site_visit' then p_visit_date end,
    p_visitor_hash,
    p_user_id
  )
  returning id into lead_id;
  return lead_id;
end;
$$;

revoke execute on function public.submit_project_lead(text, text, text, text, text, text, text, date, uuid)
  from public, anon, authenticated;
grant execute on function public.submit_project_lead(text, text, text, text, text, text, text, date, uuid)
  to service_role;

-- The signed-in customer's own project enquiries and site visits, newest first. The project's name and page address
-- come only while a visitor can see the project (approved, published, its builder active); otherwise they are null
-- and the row keeps its kind, date, status and message. Nothing about other people's leads, and no name or phone.
create function public.my_project_leads()
returns table (
  id uuid,
  kind text,
  visit_date date,
  status text,
  message text,
  created_at timestamptz,
  project_slug text,
  project_name text
)
language sql
stable
security definer
set search_path = ''
as $$
  select lead.id, lead.kind, lead.visit_date, lead.status, lead.message, lead.created_at,
         visible.slug, visible.name
  from public.project_leads lead
  left join lateral (
    select project.slug, project.name
    from public.projects project
    where project.id = lead.project_id
      and public.public_project_id(project.slug) = project.id
  ) visible on true
  where lead.user_id = (select auth.uid())
    and lead.kind in ('enquiry', 'site_visit')
  order by lead.created_at desc, lead.id desc
$$;

revoke execute on function public.my_project_leads() from public, anon, authenticated;
grant execute on function public.my_project_leads() to authenticated;
