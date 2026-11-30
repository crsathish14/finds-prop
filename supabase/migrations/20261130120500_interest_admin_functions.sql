-- Buyer interest, part 6 (ADR-226): the admin's "Buyer interest" page, the share, and the customer's own record of it
-- (owner-approved plan, 30 Nov 2026).
-- Rules:
-- 1. `admin_buyer_interest(p_closed)`: for the admin only. One row per customer per home or project with at least 3
--    points in the last 30 days, or with a call back asked in the last 30 days, while a visitor can still see it and
--    its poster is a builder or an agent (a private owner's home is left out, owner 30 Nov 2026). Each row says what
--    earned the points, whether the customer opted in, how many builders or agents they were shared with in the last
--    7 days, the call back, the last direct enquiry or site visit, the share, and whether it is in the Closed tab.
-- 2. `admin_share_interest(...)`: for the admin only, and only when every rule holds, checked here under a lock per
--    customer so two clicks cannot pass together:
--    a. the customer opted in, or asked a call back for this home in the last 30 days (their own yes);
--    b. it was never shared before (one send per customer per home);
--    c. no direct enquiry or site visit for it in the last 30 days (the row then stays for reference, greyed);
--    d. at most 3 different builders or agents per customer in 7 days (a second home of a builder already shared
--       this week does not count again);
--    e. the customer has a name and a verified phone in their profile (only these two are shared).
--    It makes a "Referred by findsprop" lead for the builder or agent (call back when the customer asked one,
--    otherwise interest), with the admin's note as the message, keeps the share and writes `interest.shared` to the
--    audit log (ids and the kind only: never the name, phone or note).
-- 3. `admin_close_interest(...)`: the admin moves a row to the Closed tab or brings it back (`interest.closed`,
--    `interest.reopened` in the audit log). Nothing is deleted.
-- 4. `my_interest_shares()`: the signed-in customer's own shares, newest first, for the line in My enquiries.
-- Rollback note: nothing destructive. Fix forward: drop the functions (referral leads already made stay with their
-- builders, as the settings hint says).

create function public.admin_buyer_interest(p_closed boolean default false)
returns table (
  user_id uuid,
  customer_name text,
  target_kind text,
  target_key text,
  target_name text,
  builder_id uuid,
  builder_name text,
  builder_kind text,
  points integer,
  earned jsonb,
  opted_in boolean,
  shared_this_week integer,
  call_back_at timestamptz,
  enquired_at timestamptz,
  shared_at timestamptz,
  closed_at timestamptz,
  last_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  if not (select public.is_super_admin()) then
    raise exception 'interest.not_admin' using errcode = '42501';
  end if;
  return query
  with per_action as (
    select action.user_id, action.property_id, action.project_id, action.action,
           sum(action.points)::integer as total, max(action.created_at) as last_at
    from public.interest_actions as action
    where action.created_at > now() - interval '30 days'
    group by action.user_id, action.property_id, action.project_id, action.action
  ),
  scored as (
    select per_action.user_id, per_action.property_id, per_action.project_id,
           sum(per_action.total)::integer as points,
           jsonb_object_agg(per_action.action, per_action.total) as earned,
           max(per_action.last_at) as last_at
    from per_action
    group by per_action.user_id, per_action.property_id, per_action.project_id
  ),
  candidates as (
    select scored.user_id, scored.property_id, scored.project_id from scored where scored.points >= 3
    union
    select state.user_id, state.property_id, state.project_id
    from public.interest_states as state
    where state.call_back_at > now() - interval '30 days'
  )
  select candidate.user_id,
         profile.full_name,
         case when candidate.property_id is not null then 'home' else 'project' end,
         coalesce(home.short_id, project.slug),
         coalesce(project.name, home.title, ''),
         builder.id,
         builder.name,
         builder.kind,
         coalesce(scored.points, 0),
         coalesce(scored.earned, '{}'::jsonb),
         profile.builder_contact,
         (select count(distinct week.builder_id)::integer
          from public.interest_shares as week
          where week.user_id = candidate.user_id and week.created_at > now() - interval '7 days'),
         case when state.call_back_at > now() - interval '30 days' then state.call_back_at end,
         public.interest_enquired_at(candidate.user_id, candidate.property_id, candidate.project_id),
         share.created_at,
         state.closed_at,
         scored.last_at
  from candidates as candidate
  join public.profiles as profile on profile.id = candidate.user_id
  join public.builders as builder
    on builder.id = public.interest_target_builder(candidate.property_id, candidate.project_id)
  left join scored
    on scored.user_id = candidate.user_id
   and (scored.property_id = candidate.property_id or scored.project_id = candidate.project_id)
  left join public.interest_states as state
    on state.user_id = candidate.user_id
   and (state.property_id = candidate.property_id or state.project_id = candidate.project_id)
  left join public.interest_shares as share
    on share.user_id = candidate.user_id
   and (share.property_id = candidate.property_id or share.project_id = candidate.project_id)
  left join public.properties as home on home.id = candidate.property_id
  left join public.projects as project on project.id = candidate.project_id
  where (home.id is null or (public.listing_is_public(home.id) and home.owner_id <> candidate.user_id))
    and (project.id is null or public.public_project_id(project.slug) = project.id)
    and builder.user_id is distinct from candidate.user_id
    and (state.closed_at is not null) = coalesce(p_closed, false)
  order by builder.name, builder.id, coalesce(scored.points, 0) desc, scored.last_at desc nulls last
  limit 500;
end;
$$;

create function public.admin_share_interest(p_user_id uuid, p_kind text, p_key text, p_note text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  target record;
  poster uuid;
  profile_row record;
  state_row record;
  call_back_open boolean;
  clean_note text := nullif(btrim(p_note), '');
  share_kind text;
  lead_ref uuid;
  enquiry_ref uuid;
  share_ref uuid;
begin
  if not (select public.is_super_admin()) then
    raise exception 'interest.not_admin' using errcode = '42501';
  end if;
  if p_user_id is null or p_kind is null or p_kind not in ('home', 'project') or p_key is null then
    raise exception 'interest.bad_share' using errcode = '22023';
  end if;
  if char_length(clean_note) > 500 then
    raise exception 'interest.note_too_long' using errcode = '22023';
  end if;
  -- One share decision at a time for a customer, so the weekly limit cannot be passed by two clicks together.
  perform pg_advisory_xact_lock(hashtext('interest_share'), hashtext(p_user_id::text));

  select found_target.property_id, found_target.project_id into target
  from public.interest_target(p_kind, p_key, true) as found_target;
  if not found then
    raise exception 'interest.not_found' using errcode = 'P0002';
  end if;
  poster := public.interest_target_builder(target.property_id, target.project_id);
  if poster is null then
    raise exception 'interest.not_found' using errcode = 'P0002';
  end if;

  -- b. one send per customer per home.
  if exists (
    select 1 from public.interest_shares as share
    where share.user_id = p_user_id
      and (share.property_id = target.property_id or share.project_id = target.project_id)
  ) then
    raise exception 'interest.already_shared' using errcode = '23505';
  end if;
  -- c. a direct enquiry or site visit in the last 30 days.
  if coalesce(public.interest_enquired_at(p_user_id, target.property_id, target.project_id)
       > now() - interval '30 days', false) then
    raise exception 'interest.enquired_directly' using errcode = 'P0001';
  end if;
  -- a. the customer's own yes.
  select profile.full_name, profile.phone, profile.builder_contact into profile_row
  from public.profiles as profile where profile.id = p_user_id;
  if not found then
    raise exception 'interest.not_found' using errcode = 'P0002';
  end if;
  select state.id, state.call_back_at into state_row
  from public.interest_states as state
  where state.user_id = p_user_id
    and (state.property_id = target.property_id or state.project_id = target.project_id);
  call_back_open := coalesce(state_row.call_back_at > now() - interval '30 days', false);
  if not (profile_row.builder_contact or call_back_open) then
    raise exception 'interest.no_consent' using errcode = '42501';
  end if;
  -- d. at most 3 builders or agents a week.
  if (
    select count(distinct week.builder_id)
    from public.interest_shares as week
    where week.user_id = p_user_id and week.created_at > now() - interval '7 days' and week.builder_id <> poster
  ) >= 3 then
    raise exception 'interest.week_limit' using errcode = 'P0001';
  end if;
  -- e. what is shared.
  if profile_row.phone is null then
    raise exception 'interest.no_phone' using errcode = 'P0001';
  end if;
  if char_length(btrim(coalesce(profile_row.full_name, ''))) < 2 then
    raise exception 'interest.no_name' using errcode = 'P0001';
  end if;

  share_kind := case when call_back_open then 'call_back' else 'interest' end;
  if target.project_id is not null then
    insert into public.project_leads (project_id, kind, referral_kind, name, phone, message)
    values (
      target.project_id, 'referral', share_kind, left(btrim(profile_row.full_name), 80),
      ltrim(profile_row.phone, '+'), clean_note
    )
    returning id into lead_ref;
  else
    insert into public.enquiries (property_id, referral_kind, name, phone, message)
    values (
      target.property_id, share_kind, left(btrim(profile_row.full_name), 80),
      ltrim(profile_row.phone, '+'), clean_note
    )
    returning id into enquiry_ref;
  end if;

  insert into public.interest_shares (
    user_id, property_id, project_id, builder_id, referral_kind, note, shared_by, project_lead_id, enquiry_id
  )
  values (
    p_user_id, target.property_id, target.project_id, poster, share_kind, clean_note, (select auth.uid()),
    lead_ref, enquiry_ref
  )
  returning id into share_ref;

  -- Ids and the kind only: never the customer's name, phone or the note.
  perform public.audit_write(
    'interest.shared', 'interest_share', share_ref::text,
    jsonb_build_object(
      'customer_id', p_user_id,
      'target_kind', p_kind,
      'target_id', coalesce(target.property_id, target.project_id),
      'builder_id', poster,
      'referral_kind', share_kind,
      'with_note', clean_note is not null
    )
  );
  return share_ref;
end;
$$;

create function public.admin_close_interest(p_user_id uuid, p_kind text, p_key text, p_closed boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target record;
  state_ref uuid;
begin
  if not (select public.is_super_admin()) then
    raise exception 'interest.not_admin' using errcode = '42501';
  end if;
  if p_user_id is null or p_kind is null or p_kind not in ('home', 'project') or p_key is null
    or p_closed is null then
    raise exception 'interest.bad_close' using errcode = '22023';
  end if;
  select found_target.property_id, found_target.project_id into target
  from public.interest_target(p_kind, p_key, false) as found_target;
  if not found or not exists (select 1 from public.profiles as profile where profile.id = p_user_id) then
    raise exception 'interest.not_found' using errcode = 'P0002';
  end if;

  if target.property_id is not null then
    insert into public.interest_states (user_id, property_id, closed_at)
    values (p_user_id, target.property_id, case when p_closed then now() end)
    on conflict (user_id, property_id) where property_id is not null
    do update set closed_at = excluded.closed_at
    returning id into state_ref;
  else
    insert into public.interest_states (user_id, project_id, closed_at)
    values (p_user_id, target.project_id, case when p_closed then now() end)
    on conflict (user_id, project_id) where project_id is not null
    do update set closed_at = excluded.closed_at
    returning id into state_ref;
  end if;

  perform public.audit_write(
    case when p_closed then 'interest.closed' else 'interest.reopened' end, 'interest_state', state_ref::text,
    jsonb_build_object(
      'customer_id', p_user_id, 'target_kind', p_kind, 'target_id', coalesce(target.property_id, target.project_id)
    )
  );
end;
$$;

-- The signed-in customer's own shares, newest first: which home or project, and when. `live` says whether a visitor
-- can still open its page (the line then links to it).
create function public.my_interest_shares()
returns table (
  id uuid,
  target_kind text,
  target_key text,
  target_slug text,
  target_name text,
  live boolean,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select share.id,
         case when share.property_id is not null then 'home' else 'project' end,
         coalesce(home.short_id, project.slug),
         coalesce(home.slug, project.slug),
         coalesce(project.name, home.title, ''),
         case
           when home.id is not null then public.listing_is_public(home.id)
           else public.public_project_id(project.slug) = project.id
         end,
         share.created_at
  from public.interest_shares as share
  left join public.properties as home on home.id = share.property_id
  left join public.projects as project on project.id = share.project_id
  where share.user_id = (select auth.uid())
  order by share.created_at desc, share.id desc
  limit 60
$$;

revoke execute on function public.admin_buyer_interest(boolean) from public, anon;
grant execute on function public.admin_buyer_interest(boolean) to authenticated;
revoke execute on function public.admin_share_interest(uuid, text, text, text) from public, anon;
grant execute on function public.admin_share_interest(uuid, text, text, text) to authenticated;
revoke execute on function public.admin_close_interest(uuid, text, text, boolean) from public, anon;
grant execute on function public.admin_close_interest(uuid, text, text, boolean) to authenticated;
revoke execute on function public.my_interest_shares() from public, anon;
grant execute on function public.my_interest_shares() to authenticated;
