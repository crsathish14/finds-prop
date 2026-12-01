-- Buyer interest, part 5 (ADR-226): the 8-second notice "Interested in {home}? Would you like the builder to call you?"
-- with Call back and Not now (owner-approved words and rules, 30 Nov 2026).
-- Rules, all here so they hold whatever the browser does:
-- 1. A notice is for a home or project with at least 5 points in the last 30 days, that a visitor can still see, whose
--    poster is a builder or an agent (never a private owner's home, owner 30 Nov 2026: their points are still counted)
--    and is not the customer themself.
-- 2. At most one notice a day per customer (an India day), across tabs and devices.
-- 3. Not for a home that is paused: after Not now, the close button or no answer 6 days, after a second Not now for the
--    same home 30 days; after Call back 30 days; after a direct enquiry or site visit 30 days. Never for a home already
--    shared with its builder or agent.
-- 4. Not for a home the chat offered in the conversation the browser is in (`p_skip`, from the chat's signed state,
--    which the server checks before it calls this).
-- 5. Showing a notice counts as "no answer" until the customer answers, so a notice closed by leaving the page is
--    paused 6 days like one that timed out.
-- 6. Call back is the customer's own yes for that one home: it is kept (`call_back_at`) and written to the audit log as
--    `consent.call_back`, with the home's id and nothing about the customer.
-- The signed-in customer is `auth.uid()`; nothing about who is asking comes from the browser.
-- Rollback note: nothing destructive. Fix forward: drop the functions.

-- The builders row (a builder or an agent) a home or project belongs to, while it is active; null for a private owner.
create function public.interest_target_builder(p_property_id uuid, p_project_id uuid)
returns uuid
language sql
stable
set search_path = ''
as $$
  select coalesce(
    (select builder.id
     from public.projects as project
     join public.builders as builder on builder.id = project.builder_id
     where project.id = p_project_id and builder.active),
    (select builder.id
     from public.properties as home
     join public.builders as builder on builder.user_id = home.owner_id
     where home.id = p_property_id and builder.active)
  )
$$;

-- When the customer last sent an enquiry or a site visit for the home or project themself (not a referral).
create function public.interest_enquired_at(p_user_id uuid, p_property_id uuid, p_project_id uuid)
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select greatest(
    (select max(enquiry.created_at) from public.enquiries as enquiry
     where enquiry.user_id = p_user_id and enquiry.property_id = p_property_id),
    (select max(lead.created_at) from public.project_leads as lead
     where lead.user_id = p_user_id and lead.project_id = p_project_id and lead.kind in ('enquiry', 'site_visit'))
  )
$$;

-- A home (by its public id) or a project (by its slug) as the two ids of the interest tables; with `p_live`, only while
-- a visitor can see it. No row when there is no such record.
create function public.interest_target(p_kind text, p_key text, p_live boolean)
returns table (property_id uuid, project_id uuid)
language sql
stable
set search_path = ''
as $$
  select home.id, null::uuid
  from public.properties as home
  where p_kind = 'home' and home.short_id = p_key and (not p_live or public.listing_is_public(home.id))
  union all
  select null::uuid, project.id
  from public.projects as project
  where p_kind = 'project' and project.slug = p_key
    and (not p_live or public.public_project_id(project.slug) = project.id)
$$;

revoke execute on function public.interest_target_builder(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.interest_enquired_at(uuid, uuid, uuid) from public, anon, authenticated;
revoke execute on function public.interest_target(text, text, boolean) from public, anon, authenticated;

-- The notice to show the signed-in customer now, or no row. Showing it is recorded at once (rule 5).
-- `kind` is home or project, `key` its public id or slug, `name` its title or name, `poster` builder or agent (for the
-- words of the thank-you).
create function public.next_interest_notice(p_skip text[] default '{}')
returns table (kind text, key text, name text, poster text)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  me uuid := (select auth.uid());
  today date := (now() at time zone 'Asia/Kolkata')::date;
  chosen record;
begin
  if me is null then
    return;
  end if;
  if coalesce(cardinality(p_skip), 0) > 100 then
    raise exception 'interest.bad_skip' using errcode = '22023';
  end if;
  -- One notice a day (rule 2).
  if exists (
    select 1 from public.interest_states as state
    where state.user_id = me
      and state.notice_shown_at is not null
      and (state.notice_shown_at at time zone 'Asia/Kolkata')::date = today
  ) then
    return;
  end if;

  select scored.property_id, scored.project_id,
         case when scored.property_id is not null then 'home' else 'project' end as target_kind,
         coalesce(home.short_id, project.slug) as target_key,
         coalesce(project.name, home.title, '') as target_name,
         builder.kind as builder_kind
  into chosen
  from (
    select action.property_id, action.project_id, sum(action.points) as points, max(action.created_at) as last_at
    from public.interest_actions as action
    where action.user_id = me and action.created_at > now() - interval '30 days'
    group by action.property_id, action.project_id
    having sum(action.points) >= 5
  ) as scored
  left join public.properties as home on home.id = scored.property_id
  left join public.projects as project on project.id = scored.project_id
  join public.builders as builder
    on builder.id = public.interest_target_builder(scored.property_id, scored.project_id)
  left join public.interest_states as state
    on state.user_id = me
   and (state.property_id = scored.property_id or state.project_id = scored.project_id)
  where (home.id is null or (public.listing_is_public(home.id) and home.owner_id <> me))
    and (project.id is null or public.public_project_id(project.slug) = project.id)
    and builder.user_id is distinct from me
    and (state.paused_until is null or state.paused_until <= now())
    and (state.call_back_at is null or state.call_back_at <= now() - interval '30 days')
    and coalesce(
      public.interest_enquired_at(me, scored.property_id, scored.project_id) > now() - interval '30 days',
      false
    ) is false
    and not exists (
      select 1 from public.interest_shares as share
      where share.user_id = me
        and (share.property_id = scored.property_id or share.project_id = scored.project_id)
    )
    and (case when home.id is not null then 'home:' || home.short_id else 'project:' || project.slug end)
      <> all (coalesce(p_skip, '{}'))
  order by scored.points desc, scored.last_at desc
  limit 1;

  if not found then
    return;
  end if;

  if chosen.property_id is not null then
    insert into public.interest_states (user_id, property_id, notice_shown_at, paused_until)
    values (me, chosen.property_id, now(), now() + interval '6 days')
    on conflict (user_id, property_id) where property_id is not null
    do update set notice_shown_at = excluded.notice_shown_at, paused_until = excluded.paused_until;
  else
    insert into public.interest_states (user_id, project_id, notice_shown_at, paused_until)
    values (me, chosen.project_id, now(), now() + interval '6 days')
    on conflict (user_id, project_id) where project_id is not null
    do update set notice_shown_at = excluded.notice_shown_at, paused_until = excluded.paused_until;
  end if;

  kind := chosen.target_kind;
  key := chosen.target_key;
  name := chosen.target_name;
  poster := case when chosen.builder_kind = 'agent' then 'agent' else 'builder' end;
  return next;
end;
$$;

-- The customer's answer to the notice shown for this home or project in the last day: `call_back`, `not_now` or
-- `close` (the close button; the same as no answer). A home with no notice shown is "not found".
create function public.answer_interest_notice(p_kind text, p_key text, p_answer text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  target record;
  state_row public.interest_states;
begin
  if me is null then
    raise exception 'interest.not_signed_in' using errcode = '42501';
  end if;
  if p_kind is null or p_kind not in ('home', 'project') or p_key is null
    or p_answer is null or p_answer not in ('call_back', 'not_now', 'close') then
    raise exception 'interest.bad_answer' using errcode = '22023';
  end if;
  select found_target.property_id, found_target.project_id into target
  from public.interest_target(p_kind, p_key, false) as found_target;
  if not found then
    raise exception 'interest.no_notice' using errcode = 'P0002';
  end if;
  select * into state_row
  from public.interest_states as state
  where state.user_id = me
    and (state.property_id = target.property_id or state.project_id = target.project_id)
    and state.notice_shown_at > now() - interval '1 day'
  for update;
  if not found then
    raise exception 'interest.no_notice' using errcode = 'P0002';
  end if;

  if p_answer = 'call_back' then
    update public.interest_states
    set call_back_at = now(), paused_until = now() + interval '30 days', closed_at = null
    where id = state_row.id;
    perform public.audit_write(
      'consent.call_back', 'interest_state', state_row.id::text,
      jsonb_build_object('target_kind', p_kind, 'target_id', coalesce(target.property_id, target.project_id))
    );
  elsif p_answer = 'not_now' then
    update public.interest_states
    set not_now_count = least(not_now_count + 1, 100),
        paused_until = now() + case when not_now_count + 1 >= 2 then interval '30 days' else interval '6 days' end
    where id = state_row.id;
  else
    update public.interest_states
    set paused_until = greatest(coalesce(paused_until, now()), now() + interval '6 days')
    where id = state_row.id;
  end if;
end;
$$;

revoke execute on function public.next_interest_notice(text[]) from public, anon;
grant execute on function public.next_interest_notice(text[]) to authenticated;
revoke execute on function public.answer_interest_notice(text, text, text) from public, anon;
grant execute on function public.answer_interest_notice(text, text, text) to authenticated;
