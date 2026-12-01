-- The admin's Lead inbox (ADR-229, owner-approved plan MANUAL_LEAD_ENTRY_PLAN.md, 1 Dec 2026).
-- Leads the admin types in (from a phone call, WhatsApp, a walk-in, or a Meta or Google ad) and, later, leads that Meta
-- and Google send by themselves, wait here until the admin checks them and presses "Send to builder".
-- Rules:
-- 1. Nothing reaches the builder before it is sent. A lead waiting here is not a `project_leads` row at all (a builder
--    reads every lead row of their projects); sending is the moment the `project_leads` row is made.
-- 2. The builder never learns where a sent lead came from: the source, the campaign and who typed or sent it stay in
--    this table, which only the super admin can read. The `project_leads` row looks like a website lead (no account,
--    no visitor hash), and its time is the moment it was sent.
-- 3. States: waiting (the default), sent (once only), discarded (with a reason), test (an ad platform's test lead,
--    never sent). Only the functions below change a row; there is no client write.
-- 4. A manual lead needs a name and a phone when it is saved; a lead from an ad may arrive without them and is fixed by
--    the admin before sending. Sending needs a project, a name, a phone and, for a site visit, a visit date.
-- 5. Ad leads (origin meta or google, written by the server in a later change) keep the platform's own lead id, unique
--    per platform, so a lead sent twice by the platform is stored once. Their source matches their platform.
-- 6. Every save, send and discard writes an audit entry with ids and kinds only: never a name, phone, email or text.
-- Rollback note: nothing else depends on the table yet. To undo: drop the five functions, then
-- `drop table public.lead_inbox;` (leads already sent stay with their builders as ordinary project leads).

create table public.lead_inbox (
  id uuid primary key default gen_random_uuid(),
  origin text not null default 'manual' check (origin in ('manual', 'meta', 'google')),
  platform_lead_id text check (char_length(platform_lead_id) between 1 and 200),
  platform_form_id text check (char_length(platform_form_id) between 1 and 200),
  source text not null
    check (source in ('meta_ad', 'google_ad', 'phone_call', 'whatsapp', 'walk_in', 'other')),
  campaign text check (char_length(campaign) <= 120),
  project_id uuid references public.projects (id) on delete set null,
  kind text not null default 'enquiry' check (kind in ('enquiry', 'site_visit', 'brochure')),
  visit_date date,
  name text check (char_length(name) <= 80),
  phone text check (phone ~ '^[0-9]{6,15}$'),
  email text check (char_length(email) <= 254),
  message text check (char_length(message) <= 1000),
  state text not null default 'waiting' check (state in ('waiting', 'sent', 'discarded', 'test')),
  discard_reason text
    check (discard_reason in ('spam', 'wrong_number', 'duplicate', 'not_interested', 'other')),
  project_lead_id uuid references public.project_leads (id) on delete set null,
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  sent_by uuid references auth.users (id) on delete set null,
  sent_at timestamptz,
  discarded_by uuid references auth.users (id) on delete set null,
  discarded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- 5. a platform lead keeps its id; a manual lead has none.
  constraint lead_inbox_platform_id check ((origin = 'manual') = (platform_lead_id is null)),
  constraint lead_inbox_platform_source check (
    (origin <> 'meta' or source = 'meta_ad') and (origin <> 'google' or source = 'google_ad')
  ),
  -- 3. a discarded lead has its reason and time; a sent one its time.
  constraint lead_inbox_discarded check (
    (state = 'discarded') = (discard_reason is not null) and (state = 'discarded') = (discarded_at is not null)
  ),
  constraint lead_inbox_sent check ((state = 'sent') = (sent_at is not null)),
  constraint lead_inbox_visit_date check (kind = 'site_visit' or visit_date is null)
);

alter table public.lead_inbox enable row level security;
revoke all on table public.lead_inbox from anon, authenticated;

-- The admin reads the inbox directly (their own session; the policy decides). Nobody writes from a client.
grant select on table public.lead_inbox to authenticated;
create policy lead_inbox_select on public.lead_inbox
  for select to authenticated
  using ((select public.is_super_admin()));

create unique index lead_inbox_platform_lead on public.lead_inbox (origin, platform_lead_id)
  where platform_lead_id is not null;
create index lead_inbox_by_lead on public.lead_inbox (project_lead_id) where project_lead_id is not null;
-- The inbox tabs (by state, newest first), the duplicate check and the retention sweep.
create index lead_inbox_by_state on public.lead_inbox (state, created_at desc);
create index lead_inbox_by_project_phone on public.lead_inbox (project_id, phone) where project_id is not null;
create index lead_inbox_by_time on public.lead_inbox (updated_at);

create trigger lead_inbox_updated_at
  before update on public.lead_inbox
  for each row execute function public.touch_updated_at();

-- Checks shared by save and send. Raises the first problem it finds.
create function public.lead_inbox_check_fields(
  p_kind text,
  p_visit_date date,
  p_name text,
  p_phone text,
  p_email text,
  p_message text,
  p_campaign text
)
returns void
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_kind is null or p_kind not in ('enquiry', 'site_visit', 'brochure') then
    raise exception 'lead_inbox.kind' using errcode = '22023';
  end if;
  if p_kind <> 'site_visit' and p_visit_date is not null then
    raise exception 'lead_inbox.visit_date' using errcode = '22023';
  end if;
  if p_name is not null and char_length(btrim(p_name)) not between 2 and 80 then
    raise exception 'lead_inbox.name' using errcode = '22023';
  end if;
  if p_phone is not null and p_phone !~ '^[0-9]{6,15}$' then
    raise exception 'lead_inbox.phone' using errcode = '22023';
  end if;
  if char_length(p_email) > 254 then
    raise exception 'lead_inbox.email' using errcode = '22023';
  end if;
  if char_length(p_message) > 1000 then
    raise exception 'lead_inbox.message' using errcode = '22023';
  end if;
  if char_length(p_campaign) > 120 then
    raise exception 'lead_inbox.campaign' using errcode = '22023';
  end if;
end;
$$;

revoke execute on function public.lead_inbox_check_fields(text, date, text, text, text, text, text)
  from public, anon, authenticated;

-- Saves a lead the admin typed in (p_id null: a new manual lead) or the admin's corrections to a lead still waiting (any
-- origin). Returns the inbox id. Empty texts are stored as null. A manual lead's source is one of the manual sources or
-- an ad; an ad lead's source stays its platform's. Only the type is always given; the rest default to null so the
-- server never has to pretend a missing value is text.
create function public.admin_save_inbox_lead(
  p_kind text,
  p_id uuid default null,
  p_project_id uuid default null,
  p_visit_date date default null,
  p_name text default null,
  p_phone text default null,
  p_email text default null,
  p_message text default null,
  p_source text default null,
  p_campaign text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean_name text := nullif(btrim(p_name), '');
  clean_phone text := nullif(btrim(p_phone), '');
  clean_email text := nullif(btrim(p_email), '');
  clean_message text := nullif(btrim(p_message), '');
  clean_campaign text := nullif(btrim(p_campaign), '');
  today date := (now() at time zone 'Asia/Kolkata')::date;
  existing record;
  saved_id uuid;
begin
  if not (select public.is_super_admin()) then
    raise exception 'lead_inbox.not_admin' using errcode = '42501';
  end if;
  perform public.lead_inbox_check_fields(
    p_kind, p_visit_date, clean_name, clean_phone, clean_email, clean_message, clean_campaign
  );
  if p_kind = 'site_visit' and p_visit_date is not null
    and (p_visit_date < today or p_visit_date > today + 365) then
    raise exception 'lead_inbox.visit_date' using errcode = '22023';
  end if;
  if p_project_id is not null and not exists (select 1 from public.projects where id = p_project_id) then
    raise exception 'lead_inbox.project_not_found' using errcode = 'P0002';
  end if;

  if p_id is null then
    -- 4. a manual lead has a name, a phone and a source from the start.
    if clean_name is null then
      raise exception 'lead_inbox.name' using errcode = '22023';
    end if;
    if clean_phone is null then
      raise exception 'lead_inbox.phone' using errcode = '22023';
    end if;
    if p_source is null
      or p_source not in ('meta_ad', 'google_ad', 'phone_call', 'whatsapp', 'walk_in', 'other') then
      raise exception 'lead_inbox.source' using errcode = '22023';
    end if;
    insert into public.lead_inbox (
      origin, source, campaign, project_id, kind, visit_date, name, phone, email, message, created_by, updated_by
    )
    values (
      'manual', p_source, clean_campaign, p_project_id, p_kind,
      case when p_kind = 'site_visit' then p_visit_date end,
      clean_name, clean_phone, clean_email, clean_message, (select auth.uid()), (select auth.uid())
    )
    returning id into saved_id;
    perform public.audit_write(
      'lead_inbox.created', 'lead_inbox', saved_id::text,
      jsonb_build_object('origin', 'manual', 'source', p_source, 'project_id', p_project_id, 'kind', p_kind)
    );
    return saved_id;
  end if;

  select inbox.id, inbox.origin, inbox.source, inbox.state into existing
  from public.lead_inbox as inbox
  where inbox.id = p_id
  for update;
  if not found then
    raise exception 'lead_inbox.not_found' using errcode = 'P0002';
  end if;
  if existing.state <> 'waiting' then
    raise exception 'lead_inbox.not_waiting' using errcode = 'P0001';
  end if;
  if existing.origin = 'manual' then
    if clean_name is null then
      raise exception 'lead_inbox.name' using errcode = '22023';
    end if;
    if clean_phone is null then
      raise exception 'lead_inbox.phone' using errcode = '22023';
    end if;
    if p_source is null
      or p_source not in ('meta_ad', 'google_ad', 'phone_call', 'whatsapp', 'walk_in', 'other') then
      raise exception 'lead_inbox.source' using errcode = '22023';
    end if;
  elsif p_source is not null and p_source <> existing.source then
    raise exception 'lead_inbox.source' using errcode = '22023';
  end if;

  update public.lead_inbox as inbox
  set source = case when existing.origin = 'manual' then p_source else inbox.source end,
      campaign = clean_campaign,
      project_id = p_project_id,
      kind = p_kind,
      visit_date = case when p_kind = 'site_visit' then p_visit_date end,
      name = clean_name,
      phone = clean_phone,
      email = clean_email,
      message = clean_message,
      updated_by = (select auth.uid())
  where inbox.id = p_id;
  perform public.audit_write(
    'lead_inbox.edited', 'lead_inbox', p_id::text,
    jsonb_build_object('origin', existing.origin, 'project_id', p_project_id, 'kind', p_kind)
  );
  return p_id;
end;
$$;

-- Sends a waiting lead to its project's builder: makes the `project_leads` row (rule 1 and 2) and marks the inbox lead
-- sent, in one transaction. Returns the new project lead's id. A lead is sent once only; a second press (by the same or
-- another admin) is refused with `lead_inbox.already_sent`.
create function public.admin_send_inbox_lead(p_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  lead record;
  lead_ref uuid;
begin
  if not (select public.is_super_admin()) then
    raise exception 'lead_inbox.not_admin' using errcode = '42501';
  end if;
  select inbox.id, inbox.origin, inbox.source, inbox.state, inbox.project_id, inbox.kind, inbox.visit_date,
         inbox.name, inbox.phone, inbox.email, inbox.message
  into lead
  from public.lead_inbox as inbox
  where inbox.id = p_id
  for update;
  if not found then
    raise exception 'lead_inbox.not_found' using errcode = 'P0002';
  end if;
  if lead.state = 'sent' then
    raise exception 'lead_inbox.already_sent' using errcode = '23505';
  end if;
  if lead.state <> 'waiting' then
    raise exception 'lead_inbox.not_waiting' using errcode = 'P0001';
  end if;
  if lead.project_id is null then
    raise exception 'lead_inbox.no_project' using errcode = 'P0001';
  end if;
  if lead.name is null or char_length(btrim(lead.name)) < 2 then
    raise exception 'lead_inbox.name' using errcode = '22023';
  end if;
  if lead.phone is null then
    raise exception 'lead_inbox.phone' using errcode = '22023';
  end if;
  if lead.kind = 'site_visit' and lead.visit_date is null then
    raise exception 'lead_inbox.visit_date' using errcode = '22023';
  end if;

  insert into public.project_leads (project_id, kind, name, phone, email, message, visit_date)
  values (lead.project_id, lead.kind, lead.name, lead.phone, lead.email, lead.message, lead.visit_date)
  returning id into lead_ref;

  update public.lead_inbox as inbox
  set state = 'sent', project_lead_id = lead_ref, sent_by = (select auth.uid()), sent_at = now(),
      updated_by = (select auth.uid())
  where inbox.id = p_id;

  perform public.audit_write(
    'lead_inbox.sent', 'lead_inbox', p_id::text,
    jsonb_build_object(
      'origin', lead.origin, 'source', lead.source, 'project_id', lead.project_id,
      'project_lead_id', lead_ref, 'kind', lead.kind
    )
  );
  return lead_ref;
end;
$$;

-- Discards a waiting lead with a reason. Nothing is deleted now; the retention job removes it after 90 days.
create function public.admin_discard_inbox_lead(p_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_state text;
begin
  if not (select public.is_super_admin()) then
    raise exception 'lead_inbox.not_admin' using errcode = '42501';
  end if;
  if p_reason is null or p_reason not in ('spam', 'wrong_number', 'duplicate', 'not_interested', 'other') then
    raise exception 'lead_inbox.reason' using errcode = '22023';
  end if;
  select inbox.state into current_state from public.lead_inbox as inbox where inbox.id = p_id for update;
  if not found then
    raise exception 'lead_inbox.not_found' using errcode = 'P0002';
  end if;
  if current_state = 'sent' then
    raise exception 'lead_inbox.already_sent' using errcode = '23505';
  end if;
  if current_state <> 'waiting' then
    raise exception 'lead_inbox.not_waiting' using errcode = 'P0001';
  end if;
  update public.lead_inbox as inbox
  set state = 'discarded', discard_reason = p_reason, discarded_by = (select auth.uid()), discarded_at = now(),
      updated_by = (select auth.uid())
  where inbox.id = p_id;
  perform public.audit_write(
    'lead_inbox.discarded', 'lead_inbox', p_id::text, jsonb_build_object('reason', p_reason)
  );
end;
$$;

-- The duplicate warning (owner, 1 Dec 2026: warn, never block): for one project and phone, the newest project lead in
-- the last 30 days (website or sent) and how many other inbox leads for the same pair are still waiting. Dates and a
-- count only: no name, phone or text of the other leads.
create function public.admin_inbox_duplicates(p_project_id uuid, p_phone text, p_exclude uuid default null)
returns table (last_lead_at timestamptz, waiting integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (select public.is_super_admin()) then
    raise exception 'lead_inbox.not_admin' using errcode = '42501';
  end if;
  return query
  select
    (select max(lead.created_at)
     from public.project_leads as lead
     where lead.project_id = p_project_id and lead.phone = p_phone
       and lead.created_at > now() - interval '30 days'),
    (select count(*)::integer
     from public.lead_inbox as inbox
     where inbox.project_id = p_project_id and inbox.phone = p_phone and inbox.state = 'waiting'
       and inbox.id is distinct from p_exclude);
end;
$$;

revoke execute on function public.admin_save_inbox_lead(text, uuid, uuid, date, text, text, text, text, text, text)
  from public, anon;
grant execute on function public.admin_save_inbox_lead(text, uuid, uuid, date, text, text, text, text, text, text)
  to authenticated;
revoke execute on function public.admin_send_inbox_lead(uuid) from public, anon;
grant execute on function public.admin_send_inbox_lead(uuid) to authenticated;
revoke execute on function public.admin_discard_inbox_lead(uuid, text) from public, anon;
grant execute on function public.admin_discard_inbox_lead(uuid, text) to authenticated;
revoke execute on function public.admin_inbox_duplicates(uuid, text, uuid) from public, anon;
grant execute on function public.admin_inbox_duplicates(uuid, text, uuid) to authenticated;
