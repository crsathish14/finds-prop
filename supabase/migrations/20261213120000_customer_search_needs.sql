-- What the AI chat remembers about a signed-in buyer, with their consent (ADR-249, AI first-time buyer plan step 5a,
-- owner 13 Dec 2026): one row per customer, holding what they are looking for (areas, city, kinds, bedrooms, budget,
-- buy or rent, project status, move-in time, a short family or office note) and two lists of public listing keys
-- (`home:<short id>`, `project:<slug>`): the homes and projects they liked (saved, hearted, enquired about, a visit
-- prepared) and the ones they said are not for them, at most 30 each.
--
-- Rules (each one here and in the chat's service, each with a named test):
-- - Nothing is remembered without consent: every need and list is empty unless `consented_at` is set. "No, thanks"
--   keeps only `declined_at`, so the question is not asked again for 90 days.
-- - It never holds income, a phone number, an email address or message text: there is no column for them, and the
--   note refuses an `@`, a run of five or more digits and the words of income or salary.
-- - A customer reads and deletes only their own row. Nobody else reads it, the admin included. Every change goes
--   through the two functions below, which act only on the caller's own row (`auth.uid()`), never on an id they send.
-- - `email_matches` is for the daily match emails of step 5b: off by default and not set by anything yet.
-- Rollback note: nothing destructive. Fix forward: drop the two functions, then table public.customer_search_needs
-- (what the chat remembered is lost; the buyers are asked again).

create table public.customer_search_needs (
  user_id uuid primary key references auth.users (id) on delete cascade,
  areas text[] not null default '{}',
  city text,
  kinds text[] not null default '{}',
  bedrooms smallint,
  budget_min bigint,
  budget_max bigint,
  deal text,
  status text,
  move_in text,
  note text,
  liked text[] not null default '{}',
  liked_kinds text[] not null default '{}',
  skipped text[] not null default '{}',
  consented_at timestamptz,
  declined_at timestamptz,
  email_matches boolean not null default false,
  updated_at timestamptz not null default now(),
  constraint customer_search_needs_one_answer check (consented_at is null or declined_at is null),
  constraint customer_search_needs_only_with_consent check (
    consented_at is not null
    or (
      areas = '{}' and city is null and kinds = '{}' and bedrooms is null and budget_min is null
      and budget_max is null and deal is null and status is null and move_in is null and note is null
      and liked = '{}' and liked_kinds = '{}' and skipped = '{}' and not email_matches
    )
  ),
  constraint customer_search_needs_areas check (
    cardinality(areas) <= 5 and char_length(array_to_string(areas, '')) <= 400
  ),
  constraint customer_search_needs_city check (city is null or char_length(city) between 1 and 80),
  constraint customer_search_needs_kinds check (
    kinds <@ array['apartment', 'villa', 'house', 'plot', 'commercial']::text[]
  ),
  constraint customer_search_needs_liked_kinds check (
    liked_kinds <@ array['apartment', 'villa', 'house', 'plot', 'commercial']::text[]
  ),
  constraint customer_search_needs_bedrooms check (bedrooms is null or bedrooms between 1 and 4),
  constraint customer_search_needs_budget check (
    (budget_min is null or budget_min >= 0)
    and (budget_max is null or budget_max >= 0)
    and (budget_min is null or budget_max is null or budget_min <= budget_max)
  ),
  constraint customer_search_needs_deal check (deal is null or deal in ('sale', 'rent')),
  constraint customer_search_needs_status check (
    status is null or status in ('new_launch', 'under_construction', 'ready_to_move')
  ),
  constraint customer_search_needs_move_in check (
    move_in is null or move_in in ('now', 'within_3_months', 'within_6_months', 'within_a_year', 'later')
  ),
  -- A short note about the family or the office, never a name, a contact or money (ADR-249).
  constraint customer_search_needs_note check (
    note is null
    or (
      char_length(note) between 1 and 120
      and note !~ '@'
      and note !~ '[0-9]{5,}'
      and note !~ '₹'
      and note !~* '\m(income|salary|salaries|earns?|earning|take[- ]?home|in[- ]?hand|ctc|lpa|per annum|rupees?|lakhs?|lacs?|crores?)\M'
    )
  ),
  constraint customer_search_needs_lists check (
    cardinality(liked) <= 30
    and cardinality(skipped) <= 30
    and (cardinality(liked) = 0
      or array_to_string(liked, ',') ~ '^(home|project):[a-z0-9-]{1,160}(,(home|project):[a-z0-9-]{1,160})*$')
    and (cardinality(skipped) = 0
      or array_to_string(skipped, ',') ~ '^(home|project):[a-z0-9-]{1,160}(,(home|project):[a-z0-9-]{1,160})*$')
  )
);

alter table public.customer_search_needs enable row level security;

revoke all on table public.customer_search_needs from anon, authenticated;
grant select, delete on table public.customer_search_needs to authenticated;

create policy customer_search_needs_select on public.customer_search_needs
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy customer_search_needs_delete on public.customer_search_needs
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- The buyer's answer to the question in the chat, from the button they pressed. Yes starts the memory; no forgets
-- anything there was and keeps the day, so the question waits 90 days. Recorded in the audit log, without any need.
create function public.buyer_memory_answer(p_remember boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null then
    raise exception 'buyer_memory.not_signed_in' using errcode = '42501';
  end if;
  if p_remember is null then
    raise exception 'buyer_memory.bad_answer' using errcode = '22023';
  end if;
  if p_remember then
    insert into public.customer_search_needs as needs (user_id, consented_at, updated_at)
    values (me, now(), now())
    on conflict (user_id) do update
      set consented_at = coalesce(needs.consented_at, now()), declined_at = null, updated_at = now();
  else
    delete from public.customer_search_needs where user_id = me;
    insert into public.customer_search_needs (user_id, declined_at, updated_at) values (me, now(), now());
  end if;
  perform public.audit_write(
    'consent.buyer_memory', 'customer_search_needs', me::text, jsonb_build_object('remember', p_remember)
  );
end;
$$;

-- What the chat learned, for a customer who agreed: a need that is null (or an empty list) keeps what was there; a
-- listing key joins the front of its list (newest first, each once, at most 30), and leaves the other list, so a home
-- the buyer liked after turning it down is liked. Without consent nothing is kept and the answer is false.
create function public.buyer_memory_learn(
  p_areas text[] default null,
  p_city text default null,
  p_kinds text[] default null,
  p_bedrooms smallint default null,
  p_budget_min bigint default null,
  p_budget_max bigint default null,
  p_deal text default null,
  p_status text default null,
  p_move_in text default null,
  p_note text default null,
  p_liked text[] default null,
  p_liked_kinds text[] default null,
  p_skipped text[] default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  row_now public.customer_search_needs;
  liked_now text[];
  skipped_now text[];
begin
  if me is null then
    raise exception 'buyer_memory.not_signed_in' using errcode = '42501';
  end if;
  select * into row_now from public.customer_search_needs where user_id = me for update;
  if not found or row_now.consented_at is null then
    return false;
  end if;
  liked_now := row_now.liked;
  skipped_now := row_now.skipped;
  if coalesce(cardinality(p_liked), 0) > 0 then
    skipped_now := array(select entry from unnest(skipped_now) as entry where entry <> all (p_liked));
    liked_now := array(
      select entry from (
        select entry, min(place) as first_at
        from unnest(p_liked || liked_now) with ordinality as listed(entry, place)
        group by entry
      ) as entries order by first_at limit 30
    );
  end if;
  if coalesce(cardinality(p_skipped), 0) > 0 then
    liked_now := array(select entry from unnest(liked_now) as entry where entry <> all (p_skipped));
    skipped_now := array(
      select entry from (
        select entry, min(place) as first_at
        from unnest(p_skipped || skipped_now) with ordinality as listed(entry, place)
        group by entry
      ) as entries order by first_at limit 30
    );
  end if;
  update public.customer_search_needs
  set areas = case when coalesce(cardinality(p_areas), 0) > 0 then p_areas else areas end,
      city = coalesce(p_city, city),
      kinds = case when coalesce(cardinality(p_kinds), 0) > 0 then p_kinds else kinds end,
      bedrooms = coalesce(p_bedrooms, bedrooms),
      budget_min = case when p_budget_min is not null or p_budget_max is not null then p_budget_min else budget_min end,
      budget_max = case when p_budget_min is not null or p_budget_max is not null then p_budget_max else budget_max end,
      deal = coalesce(p_deal, deal),
      status = coalesce(p_status, status),
      move_in = coalesce(p_move_in, move_in),
      note = coalesce(p_note, note),
      liked = liked_now,
      liked_kinds = case
        when coalesce(cardinality(p_liked_kinds), 0) > 0
          then array(select distinct kind from unnest(p_liked_kinds || liked_kinds) as kind order by kind)
        else liked_kinds
      end,
      skipped = skipped_now,
      updated_at = now()
  where user_id = me;
  return true;
end;
$$;

-- "Forget it": the buyer's own row goes, whatever it held. Recorded in the audit log, without any need.
create function public.buyer_memory_forget()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  removed boolean;
begin
  if me is null then
    raise exception 'buyer_memory.not_signed_in' using errcode = '42501';
  end if;
  delete from public.customer_search_needs where user_id = me;
  removed := found;
  if removed then
    perform public.audit_write('consent.buyer_memory_forget', 'customer_search_needs', me::text, '{}'::jsonb);
  end if;
  return removed;
end;
$$;

revoke execute on function public.buyer_memory_answer(boolean) from public, anon;
grant execute on function public.buyer_memory_answer(boolean) to authenticated;
revoke execute on function public.buyer_memory_learn(
  text[], text, text[], smallint, bigint, bigint, text, text, text, text, text[], text[], text[]
) from public, anon;
grant execute on function public.buyer_memory_learn(
  text[], text, text[], smallint, bigint, bigint, text, text, text, text, text[], text[], text[]
) to authenticated;
revoke execute on function public.buyer_memory_forget() from public, anon;
grant execute on function public.buyer_memory_forget() to authenticated;
