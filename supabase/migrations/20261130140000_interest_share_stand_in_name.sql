-- Buyer interest (ADR-226), owner 30 Nov 2026: a customer with no name in their profile can still be shared. Name is
-- optional at sign-in, and the lead tables need a name of 2 to 80 characters, so `admin_share_interest` refused such a
-- customer (`interest.no_name`). It now sends the stand-in name "findsprop customer" instead; the builder or agent still
-- gets the verified phone, which is what they call. A customer who has a name is shared under it, as before.
-- `admin_share_interest` is replaced whole: everything else is copied unchanged from
-- 20261130120500_interest_admin_functions.sql (same arguments, so no type change; same grants).
-- Rollback note: not destructive. To undo, fix forward with a new migration that restores the previous function body
-- (leads already made with the stand-in name keep it).

create or replace function public.admin_share_interest(p_user_id uuid, p_kind text, p_key text, p_note text default null)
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
  -- The name the builder or agent sees: the customer's own, or this stand-in when the profile has none (owner,
  -- 30 Nov 2026).
  shared_name text;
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
  shared_name := case
    when char_length(btrim(coalesce(profile_row.full_name, ''))) >= 2 then left(btrim(profile_row.full_name), 80)
    else 'findsprop customer'
  end;

  share_kind := case when call_back_open then 'call_back' else 'interest' end;
  if target.project_id is not null then
    insert into public.project_leads (project_id, kind, referral_kind, name, phone, message)
    values (
      target.project_id, 'referral', share_kind, shared_name,
      ltrim(profile_row.phone, '+'), clean_note
    )
    returning id into lead_ref;
  else
    insert into public.enquiries (property_id, referral_kind, name, phone, message)
    values (
      target.property_id, share_kind, shared_name,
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

revoke execute on function public.admin_share_interest(uuid, text, text, text) from public, anon;
grant execute on function public.admin_share_interest(uuid, text, text, text) to authenticated;
