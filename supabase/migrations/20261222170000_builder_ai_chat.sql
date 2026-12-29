-- Builder posting, PR 9 (ADR-259): the AI chat that fills a project's boxes, and what the team needs to keep it safe.
--
-- The chat itself stores nothing: the conversation lives in the builder's browser. This migration adds only what the
-- plan (docs/builder-posting-plan.md, "Limits and failure", "Limits, loop tracking and what admin sees") asks of the
-- database:
--
--   1. `builder_ai_problem_reports`: the conversation, saved ONLY when the builder presses "Report a problem". The
--      saved copy holds the messages, the AI's replies and the values it filled, nothing else. Phone numbers and email
--      addresses are masked in the database before the row is written (`mask_contact_text`), so no caller can skip it.
--      Only the super admin can read it (through `admin_ai_problem_reports`), add a note, mark it resolved or delete
--      it. A report is deleted after 30 days (`purge_ai_problem_reports`, scheduled below), or at once when the builder
--      asks (`delete_my_ai_problem_reports`). RLS is on and no client role holds any privilege on the table.
--   2. `builder_ai_blocks`: the super admin can stop the builder AI for one builder. The steps keep working for them.
--      `my_ai_blocked()` tells the server whether the signed-in builder is blocked.
--   3. `admin_builder_ai_usage(hours)`: the "AI usage" screen's numbers, from `ai_usage_events` (counts, tokens, stop
--      reasons, never text), for the super admin only.
-- Nothing here changes a row that is already there. Rollback: supabase/rollbacks/20261222170000.sql (reviewed, never
-- run automatically).

-- ------------------------------------------------------------------------------------------------ masking

-- Phone numbers (ten digits or more, with the usual spaces, dots, brackets and dashes between them, Tamil digits too)
-- and email addresses become "[phone hidden]" and "[email hidden]". The same two patterns are in the app
-- (`maskContacts`); this one is the rule that decides what is stored.
create function public.mask_contact_text(p_text text)
returns text
language sql
immutable
set search_path = ''
as $$
  select regexp_replace(
    regexp_replace(
      p_text,
      '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}',
      '[email hidden]',
      'g'
    ),
    '\+?([0-9௦-௯][[:space:]().-]?){9,}[0-9௦-௯]',
    '[phone hidden]',
    'g'
  )
$$;

revoke execute on function public.mask_contact_text(text) from public, anon, authenticated;
grant execute on function public.mask_contact_text(text) to service_role;

-- ------------------------------------------------------------------------------------------------ reports

create table public.builder_ai_problem_reports (
  id uuid primary key default gen_random_uuid(),
  -- The person who pressed the button. A deleted account takes its reports with it.
  user_id uuid not null references auth.users (id) on delete cascade,
  -- The project the chat was filling, when it was saved by then.
  project_id uuid references public.projects (id) on delete set null,
  -- The chat's random id: it ties the report to the usage rows of the same chat (numbers only).
  chat_id uuid not null,
  created_at timestamptz not null default now(),
  -- Kept 30 days (owner, 19 Dec 2026). The purge job deletes what has passed this time.
  expires_at timestamptz not null default now() + interval '30 days',
  -- [{ "role": "builder" | "ai", "text": "..." }], masked, at most 60 messages.
  messages jsonb not null
    check (jsonb_typeof(messages) = 'array' and jsonb_array_length(messages) <= 60),
  -- The boxes the AI filled: { "box name": value }, masked.
  filled jsonb not null default '{}'
    check (jsonb_typeof(filled) = 'object' and octet_length(filled::text) <= 30000),
  admin_note text check (admin_note is null or char_length(admin_note) <= 1000),
  resolved_at timestamptz,
  resolved_by uuid references auth.users (id) on delete set null,
  unique (user_id, chat_id),
  check (octet_length(messages::text) <= 150000)
);

alter table public.builder_ai_problem_reports enable row level security;
revoke all on table public.builder_ai_problem_reports from anon, authenticated;
create index builder_ai_problem_reports_by_expiry on public.builder_ai_problem_reports (expires_at);
create index builder_ai_problem_reports_by_user on public.builder_ai_problem_reports (user_id, created_at desc);

-- Saves one report for the signed-in builder (or the super admin acting for one). The messages and the values are
-- checked, masked and cut here; the caller cannot name the owner, the time or the expiry. A second report for the same
-- chat replaces the first. At most 20 reports are kept per person at one time.
create function public.report_ai_problem(
  p_chat_id uuid,
  p_messages jsonb,
  p_filled jsonb,
  p_project_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller constant uuid := (select auth.uid());
  clean_messages jsonb;
  clean_filled jsonb;
  report_id uuid;
  kept integer;
begin
  if caller is null
     or not ((select public.current_builder_id()) is not null or (select public.is_super_admin())) then
    raise exception 'ai_report.not_allowed' using errcode = '42501';
  end if;
  if p_chat_id is null
     or p_messages is null or jsonb_typeof(p_messages) <> 'array'
     or jsonb_array_length(p_messages) not between 1 and 60
     or p_filled is null or jsonb_typeof(p_filled) <> 'object' then
    raise exception 'ai_report.bad_input' using errcode = '22023';
  end if;
  -- The project must be the caller's own (a builder), unless the caller is the super admin.
  if p_project_id is not null and not (select public.is_super_admin()) then
    if not exists (
      select 1 from public.projects as project
      where project.id = p_project_id and project.builder_id = (select public.current_builder_id())
    ) then
      raise exception 'ai_report.not_allowed' using errcode = '42501';
    end if;
  end if;

  -- Every message is a builder's or the AI's, a plain string of at most 2,000 characters; contact details are masked.
  if exists (
    select 1 from jsonb_array_elements(p_messages) as message
    where (
      jsonb_typeof(message) = 'object'
      and (message ->> 'role') in ('builder', 'ai')
      and jsonb_typeof(message -> 'text') = 'string'
      and char_length(message ->> 'text') <= 2000
    ) is not true
  ) then
    raise exception 'ai_report.bad_input' using errcode = '22023';
  end if;
  select jsonb_agg(
           jsonb_build_object('role', message.value ->> 'role', 'text', public.mask_contact_text(message.value ->> 'text'))
           order by message.ordinality
         )
  into clean_messages
  from jsonb_array_elements(p_messages) with ordinality as message (value, ordinality);

  -- The values: the contact box is dropped, and every text in the rest is masked. Numbers stay as they are.
  select coalesce(jsonb_object_agg(field.key, case
           when jsonb_typeof(field.value) = 'string'
             then to_jsonb(public.mask_contact_text(field.value #>> '{}'))
           when jsonb_typeof(field.value) = 'array'
             then (
               select coalesce(jsonb_agg(case
                        when jsonb_typeof(item.value) = 'string'
                          then to_jsonb(public.mask_contact_text(item.value #>> '{}'))
                        else item.value
                      end order by item.ordinality), '[]'::jsonb)
               from jsonb_array_elements(field.value) with ordinality as item (value, ordinality)
             )
           else field.value
         end), '{}'::jsonb)
  into clean_filled
  from jsonb_each(p_filled) as field
  where field.key <> 'contactPhone';
  if octet_length(clean_filled::text) > 30000 then
    raise exception 'ai_report.bad_input' using errcode = '22023';
  end if;

  select count(*) into kept
  from public.builder_ai_problem_reports as report
  where report.user_id = caller and report.chat_id <> p_chat_id;
  if kept >= 20 then
    raise exception 'ai_report.too_many' using errcode = '53400';
  end if;

  insert into public.builder_ai_problem_reports (user_id, project_id, chat_id, messages, filled)
  values (caller, p_project_id, p_chat_id, clean_messages, clean_filled)
  on conflict (user_id, chat_id) do update
    set project_id = excluded.project_id,
        messages = excluded.messages,
        filled = excluded.filled,
        created_at = now(),
        expires_at = now() + interval '30 days',
        resolved_at = null,
        resolved_by = null
  returning id into report_id;
  -- Ids only: no message, name or number goes into the log.
  perform public.audit_write('ai_problem.reported', 'ai_problem', report_id::text, '{}'::jsonb);
  return report_id;
end;
$$;

-- "Delete my report": at once, whatever its age. Returns how many were deleted.
create function public.delete_my_ai_problem_reports()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller constant uuid := (select auth.uid());
  gone integer;
begin
  if caller is null then
    raise exception 'ai_report.not_allowed' using errcode = '42501';
  end if;
  delete from public.builder_ai_problem_reports as report where report.user_id = caller;
  get diagnostics gone = row_count;
  if gone > 0 then
    perform public.audit_write('ai_problem.deleted_by_owner', 'ai_problem', null, jsonb_build_object('count', gone));
  end if;
  return gone;
end;
$$;

-- The super admin's list: newest first, with the builder's name and the project's name. `p_include_resolved` false lists only
-- the reports still open.
create function public.admin_ai_problem_reports(p_include_resolved boolean default false)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (select public.is_super_admin()) then
    raise exception 'ai_report.not_allowed' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', report.id,
      'createdAt', report.created_at,
      'expiresAt', report.expires_at,
      'builderName', builder.name,
      'projectName', project.name,
      'projectId', report.project_id,
      'messages', report.messages,
      'filled', report.filled,
      'adminNote', report.admin_note,
      'resolvedAt', report.resolved_at
    ) order by report.created_at desc)
    from public.builder_ai_problem_reports as report
    left join public.builders as builder on builder.user_id = report.user_id
    left join public.projects as project on project.id = report.project_id
    where p_include_resolved or report.resolved_at is null
  ), '[]'::jsonb);
end;
$$;

-- Saves the note and the state of one report. Marking it resolved sets the time and the person; opening it again clears both.
create function public.admin_review_ai_problem(p_id uuid, p_note text, p_resolved boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if not (select public.is_super_admin()) then
    raise exception 'ai_report.not_allowed' using errcode = '42501';
  end if;
  if note is not null and char_length(note) > 1000 then
    raise exception 'ai_report.bad_input' using errcode = '22023';
  end if;
  update public.builder_ai_problem_reports as report
  set admin_note = note,
      resolved_at = case when p_resolved then coalesce(report.resolved_at, now()) else null end,
      resolved_by = case when p_resolved then coalesce(report.resolved_by, (select auth.uid())) else null end
  where report.id = p_id;
  if not found then
    raise exception 'ai_report.not_found' using errcode = 'P0002';
  end if;
  perform public.audit_write(
    'ai_problem.reviewed', 'ai_problem', p_id::text, jsonb_build_object('resolved', p_resolved)
  );
end;
$$;

create function public.admin_delete_ai_problem(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (select public.is_super_admin()) then
    raise exception 'ai_report.not_allowed' using errcode = '42501';
  end if;
  delete from public.builder_ai_problem_reports as report where report.id = p_id;
  if not found then
    raise exception 'ai_report.not_found' using errcode = 'P0002';
  end if;
  perform public.audit_write('ai_problem.deleted', 'ai_problem', p_id::text, '{}'::jsonb);
end;
$$;

-- The 30 days: deletes every report whose time has passed. The system only. Returns how many were deleted.
create function public.purge_ai_problem_reports()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  gone integer;
begin
  delete from public.builder_ai_problem_reports as report where report.expires_at < now();
  get diagnostics gone = row_count;
  if gone > 0 then
    perform public.audit_write('ai_problem.purged', 'ai_problem', null, jsonb_build_object('count', gone));
  end if;
  return gone;
end;
$$;

-- ------------------------------------------------------------------------------------------------ the block

create table public.builder_ai_blocks (
  builder_id uuid primary key references public.builders (id) on delete cascade,
  blocked_at timestamptz not null default now(),
  blocked_by uuid references auth.users (id) on delete set null
);

alter table public.builder_ai_blocks enable row level security;
revoke all on table public.builder_ai_blocks from anon, authenticated;

-- True when the signed-in builder may not use the builder AI. The super admin is never blocked.
create function public.my_ai_blocked()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.builder_ai_blocks as block
    where block.builder_id = (select public.current_builder_id())
  )
$$;

create function public.admin_set_builder_ai_block(p_builder_id uuid, p_blocked boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (select public.is_super_admin()) then
    raise exception 'ai_block.not_allowed' using errcode = '42501';
  end if;
  if not exists (select 1 from public.builders as builder where builder.id = p_builder_id) then
    raise exception 'ai_block.not_found' using errcode = 'P0002';
  end if;
  if p_blocked then
    insert into public.builder_ai_blocks (builder_id, blocked_by)
    values (p_builder_id, (select auth.uid()))
    on conflict (builder_id) do nothing;
  else
    delete from public.builder_ai_blocks as block where block.builder_id = p_builder_id;
  end if;
  perform public.audit_write(
    'ai_block.changed', 'builder', p_builder_id::text, jsonb_build_object('blocked', p_blocked)
  );
end;
$$;

-- ------------------------------------------------------------------------------------------------ the usage screen

-- One entry per person who used the builder AI in the last `p_hours` hours (1 to 720), most calls first, at most 50:
-- the calls, the tokens, the busiest hour, the stop reasons of the calls that did not end well, and whether the
-- builder is blocked. Numbers and reason words only; the table holds no text.
create function public.admin_builder_ai_usage(p_hours integer default 24)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  since timestamptz;
begin
  if not (select public.is_super_admin()) then
    raise exception 'ai_usage.not_allowed' using errcode = '42501';
  end if;
  if p_hours is null or p_hours not between 1 and 720 then
    raise exception 'ai_usage.bad_range' using errcode = '22023';
  end if;
  since := now() - make_interval(hours => p_hours);
  return coalesce((
    select jsonb_agg(person.entry order by (person.entry ->> 'calls')::integer desc, person.entry ->> 'userId')
    from (
      select jsonb_build_object(
        'userId', usage.user_id,
        'builderId', builder.id,
        'builderName', builder.name,
        'calls', count(*),
        'fillCalls', count(*) filter (where usage.topic = 'builder_fill'),
        'chatCalls', count(*) filter (where usage.topic = 'builder_chat'),
        'chats', count(distinct usage.chat_id),
        'inputTokens', coalesce(sum(usage.input_tokens), 0),
        'cachedInputTokens', coalesce(sum(usage.cached_input_tokens), 0),
        'outputTokens', coalesce(sum(usage.output_tokens), 0),
        'badEndings', count(*) filter (where usage.outcome <> 'answered'),
        'lastAt', max(usage.occurred_at),
        'busiestHour', (
          select max(hourly.calls) from (
            select count(*) as calls
            from public.ai_usage_events as other
            where other.user_id = usage.user_id
              and other.topic in ('builder_fill', 'builder_chat')
              and other.occurred_at >= since
            group by date_trunc('hour', other.occurred_at)
          ) as hourly
        ),
        'reasons', (
          select coalesce(jsonb_object_agg(reasoned.reason, reasoned.calls), '{}'::jsonb)
          from (
            select coalesce(other.limited_by, other.fallback_reason, other.outcome) as reason, count(*) as calls
            from public.ai_usage_events as other
            where other.user_id = usage.user_id
              and other.topic in ('builder_fill', 'builder_chat')
              and other.occurred_at >= since
              and other.outcome <> 'answered'
            group by 1
          ) as reasoned
        ),
        'blocked', exists (select 1 from public.builder_ai_blocks as block where block.builder_id = builder.id)
      ) as entry
      from public.ai_usage_events as usage
      left join public.builders as builder on builder.user_id = usage.user_id
      where usage.topic in ('builder_fill', 'builder_chat')
        and usage.user_id is not null
        and usage.occurred_at >= since
      group by usage.user_id, builder.id, builder.name
      order by count(*) desc
      limit 50
    ) as person
  ), '[]'::jsonb);
end;
$$;

-- ------------------------------------------------------------------------------------------------ who may run what

revoke execute on function public.report_ai_problem(uuid, jsonb, jsonb, uuid) from public, anon, authenticated;
revoke execute on function public.delete_my_ai_problem_reports() from public, anon, authenticated;
revoke execute on function public.admin_ai_problem_reports(boolean) from public, anon, authenticated;
revoke execute on function public.admin_review_ai_problem(uuid, text, boolean) from public, anon, authenticated;
revoke execute on function public.admin_delete_ai_problem(uuid) from public, anon, authenticated;
revoke execute on function public.purge_ai_problem_reports() from public, anon, authenticated;
revoke execute on function public.my_ai_blocked() from public, anon, authenticated;
revoke execute on function public.admin_set_builder_ai_block(uuid, boolean) from public, anon, authenticated;
revoke execute on function public.admin_builder_ai_usage(integer) from public, anon, authenticated;

grant execute on function public.report_ai_problem(uuid, jsonb, jsonb, uuid) to authenticated, service_role;
grant execute on function public.delete_my_ai_problem_reports() to authenticated, service_role;
grant execute on function public.admin_ai_problem_reports(boolean) to authenticated, service_role;
grant execute on function public.admin_review_ai_problem(uuid, text, boolean) to authenticated, service_role;
grant execute on function public.admin_delete_ai_problem(uuid) to authenticated, service_role;
grant execute on function public.purge_ai_problem_reports() to service_role;
grant execute on function public.my_ai_blocked() to authenticated, service_role;
grant execute on function public.admin_set_builder_ai_block(uuid, boolean) to authenticated, service_role;
grant execute on function public.admin_builder_ai_usage(integer) to authenticated, service_role;

-- Every night at 03:15 in India (21:45 UTC), a little after the retention job. Scheduling again under the same name
-- replaces the job; `select cron.unschedule('ai-problem-purge');` stops it.
select cron.schedule('ai-problem-purge', '45 21 * * *', 'select public.purge_ai_problem_reports()');
