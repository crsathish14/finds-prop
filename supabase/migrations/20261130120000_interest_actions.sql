-- Buyer interest, part 1 (ADR-226, owner-approved plan of 30 Nov 2026): what a signed-in customer did with a home or a
-- project, and the points it earned, counted over a moving 30-day window. The app records these quietly (only while
-- the server setting FLAG_BUYER_INTEREST is on), from the chat's tools that ran and from the website; never from what
-- anyone wrote.
-- Rules:
-- 1. `interest_actions`: one row per action. Only the server writes and reads it (service role); RLS is on and no client
--    role holds any privilege, the same as `ai_usage_events`. Builders and agents never see it (owner).
-- 2. The points of each action are fixed by the plan and a check ties them to the action, so a wrong number cannot be
--    stored: asked a home's details 1 (each message), opened its page 1 (once a day), EMI or price worked out 2,
--    compared it 2 (once a day), asked about its builder or agent 1, saved it 3 (once in 30 days), asked about visit
--    days 3, came back to it on another day 2 (added by the function, once a day).
-- 3. `record_interest(p_user_id, p_items)`: the server's only way in. It looks each home up by its public id and each
--    project by its slug, and records nothing for one a visitor cannot see. Days are India days. One action of a kind
--    for a home is kept per call (one chat message), so a tool called twice in a message counts once.
-- 4. Old rows are deleted 30 days after they happened by the nightly retention job (a later migration).
-- Rollback note: nothing else depends on the table, and the app tolerates a failed write (it logs and carries on).
-- To undo: take the writer out of the app, then `drop function public.record_interest(uuid, jsonb);` and
-- `drop table public.interest_actions;`, or fix forward.

create table public.interest_actions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  property_id uuid references public.properties (id) on delete cascade,
  project_id uuid references public.projects (id) on delete cascade,
  action text not null check (
    action in ('details', 'page_view', 'emi', 'compare', 'builder', 'saved', 'visit_days', 'came_back')
  ),
  points smallint not null,
  source text not null check (source in ('chat', 'site')),
  created_at timestamptz not null default now(),
  -- A row is about one home or one project, never both.
  constraint interest_actions_one_target check (num_nonnulls(property_id, project_id) = 1),
  -- The plan's points, and no other number.
  constraint interest_actions_points check (
    points = case action
      when 'details' then 1
      when 'page_view' then 1
      when 'emi' then 2
      when 'compare' then 2
      when 'builder' then 1
      when 'saved' then 3
      when 'visit_days' then 3
      when 'came_back' then 2
    end
  )
);

alter table public.interest_actions enable row level security;

-- No policy and no grant: only the service role and the database's own functions read it.
revoke all on table public.interest_actions from anon, authenticated;

-- A customer's points per home in the window (the notice, the admin's page, the "once a day" checks).
create index interest_actions_by_user on public.interest_actions (user_id, created_at desc);
-- The retention sweep.
create index interest_actions_by_time on public.interest_actions (created_at);
-- The deletes that follow a home or a project being deleted.
create index interest_actions_by_property on public.interest_actions (property_id) where property_id is not null;
create index interest_actions_by_project on public.interest_actions (project_id) where project_id is not null;

-- Records what one customer did. `p_items` is a list of at most 30 objects:
--   { "kind": "home" | "project", "key": public id or slug, "action": one of the actions above but `came_back`,
--     "source": "chat" | "site" }.
-- Answers how many rows it added. A home or project nobody can see is skipped, as are repeats the rules leave out.
create function public.record_interest(p_user_id uuid, p_items jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  today date := (now() at time zone 'Asia/Kolkata')::date;
  item jsonb;
  item_kind text;
  item_key text;
  item_action text;
  item_source text;
  home_ref uuid;
  project_ref uuid;
  added integer := 0;
begin
  if p_user_id is null or p_items is null or jsonb_typeof(p_items) <> 'array'
    or jsonb_array_length(p_items) > 30 then
    raise exception 'interest.bad_items' using errcode = '22023';
  end if;

  for item in select value from jsonb_array_elements(p_items) loop
    if jsonb_typeof(item) <> 'object' then
      raise exception 'interest.bad_item' using errcode = '22023';
    end if;
    item_kind := item ->> 'kind';
    item_key := item ->> 'key';
    item_action := item ->> 'action';
    item_source := item ->> 'source';
    if item_kind is null or item_kind not in ('home', 'project')
      or item_key is null or char_length(item_key) not between 1 and 160
      or item_action is null
      or item_action not in ('details', 'page_view', 'emi', 'compare', 'builder', 'saved', 'visit_days')
      or item_source is null or item_source not in ('chat', 'site') then
      raise exception 'interest.bad_item' using errcode = '22023';
    end if;

    home_ref := null;
    project_ref := null;
    if item_kind = 'home' then
      select listing.id into home_ref
      from public.properties as listing
      where listing.short_id = item_key and public.listing_is_public(listing.id);
      continue when home_ref is null;
    else
      project_ref := public.public_project_id(item_key);
      continue when project_ref is null;
    end if;

    -- One of each action for a home per call (one chat message, one page).
    continue when exists (
      select 1 from public.interest_actions as earlier
      where earlier.user_id = p_user_id
        and (earlier.property_id = home_ref or earlier.project_id = project_ref)
        and earlier.action = item_action
        and earlier.created_at = now()
    );
    -- Opening its page and comparing it count once a day.
    continue when item_action in ('page_view', 'compare') and exists (
      select 1 from public.interest_actions as earlier
      where earlier.user_id = p_user_id
        and (earlier.property_id = home_ref or earlier.project_id = project_ref)
        and earlier.action = item_action
        and (earlier.created_at at time zone 'Asia/Kolkata')::date = today
    );
    -- Saving it counts once in the window (a heart pressed again and again earns nothing more).
    continue when item_action = 'saved' and exists (
      select 1 from public.interest_actions as earlier
      where earlier.user_id = p_user_id
        and (earlier.property_id = home_ref or earlier.project_id = project_ref)
        and earlier.action = 'saved'
        and earlier.created_at > now() - interval '30 days'
    );

    -- Came back to it on another day: something on an earlier day in the window, and nothing of the kind today yet.
    if exists (
      select 1 from public.interest_actions as earlier
      where earlier.user_id = p_user_id
        and (earlier.property_id = home_ref or earlier.project_id = project_ref)
        and earlier.created_at > now() - interval '30 days'
        and (earlier.created_at at time zone 'Asia/Kolkata')::date < today
    ) and not exists (
      select 1 from public.interest_actions as earlier
      where earlier.user_id = p_user_id
        and (earlier.property_id = home_ref or earlier.project_id = project_ref)
        and earlier.action = 'came_back'
        and (earlier.created_at at time zone 'Asia/Kolkata')::date = today
    ) then
      insert into public.interest_actions (user_id, property_id, project_id, action, points, source)
      values (p_user_id, home_ref, project_ref, 'came_back', 2, item_source);
      added := added + 1;
    end if;

    insert into public.interest_actions (user_id, property_id, project_id, action, points, source)
    values (
      p_user_id, home_ref, project_ref, item_action,
      case item_action
        when 'details' then 1
        when 'page_view' then 1
        when 'emi' then 2
        when 'compare' then 2
        when 'builder' then 1
        when 'saved' then 3
        when 'visit_days' then 3
      end,
      item_source
    );
    added := added + 1;
  end loop;
  return added;
end;
$$;

revoke execute on function public.record_interest(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.record_interest(uuid, jsonb) to service_role;
