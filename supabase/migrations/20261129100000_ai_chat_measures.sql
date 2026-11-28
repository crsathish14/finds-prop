-- AI chat measures (owner, 29 Nov 2026, AI upgrade piece E): how long people chat, what they ask about, which searches
-- found nothing, and how many enquiries and site visits the chat brings. Facts only, never what was said: the owner
-- decided the admin page shows topics and failed searches, and no message text is stored.
--   1. `ai_usage_events` gains three nullable columns: `chat_id` (a random id the chat makes for one conversation, no
--      person in it), `topic` (a snake_case word made by code from the tools that ran) and `no_match` (the filters of a
--      search that found nothing: only the keys below, short values, never the customer's words).
--   2. `ai_chat_leads`: one row per enquiry or site visit sent from the chat's confirm card (kind, time, the proposal's
--      id so a repeated click counts once, and a chat id; no person, no phone, no listing). Only the server writes it (service role); RLS on and no client grants, like
--      `ai_usage_events`. It holds nothing personal, so the retention job does not sweep it.
--   3. `admin_ai_chat_measures()`: the last 30 days of these for the super admin's AI assistant page; anyone else is
--      refused, like `admin_ai_assistant_overview()`.
-- Rollback note: additive. To undo, run supabase/rollbacks/20261129100000.sql by hand after going back to an app that
-- does not write the new columns or table (it drops the function, the table and the three columns).

alter table public.ai_usage_events
  add column chat_id uuid,
  add column topic text check (topic ~ '^[a-z][a-z_]*$' and char_length(topic) <= 40),
  add column no_match jsonb check (
    no_match is null or (
      jsonb_typeof(no_match) = 'object'
      and no_match - array['tool', 'locality', 'city', 'bhk', 'maxPrice', 'listingType', 'propertyType', 'status']
        = '{}'::jsonb
      and char_length(no_match::text) <= 600
    )
  );

create table public.ai_chat_leads (
  id uuid primary key default gen_random_uuid(),
  occurred_at timestamptz not null default now(),
  kind text not null check (kind in ('enquiry', 'site_visit')),
  chat_id uuid,
  -- The signed proposal's id: the same proposal sends once (a second click finds the first result), so it counts once.
  proposal_id text not null unique check (char_length(proposal_id) between 1 and 128)
);

alter table public.ai_chat_leads enable row level security;
-- No policy and no grant, like ai_usage_events: the server writes it with the service role, the admin reads it only
-- through admin_ai_chat_measures().
revoke all on table public.ai_chat_leads from anon, authenticated;

create index ai_chat_leads_by_time on public.ai_chat_leads (occurred_at);

create function public.admin_ai_chat_measures()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  since constant timestamptz :=
    (date_trunc('day', now() at time zone 'Asia/Kolkata') - interval '29 days') at time zone 'Asia/Kolkata';
begin
  if not (select public.is_super_admin()) then
    raise exception 'ai_assistant.not_allowed' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'days', coalesce((
      select jsonb_agg(jsonb_build_object(
        'day', coalesce(messages.day, leads.day),
        'chats', coalesce(messages.chats, 0),
        'messages', coalesce(messages.messages, 0),
        'failed', coalesce(messages.failed, 0),
        'enquiries', coalesce(leads.enquiries, 0),
        'siteVisits', coalesce(leads.site_visits, 0)
      ) order by coalesce(messages.day, leads.day))
      from (
        select
          (usage.occurred_at at time zone 'Asia/Kolkata')::date as day,
          count(distinct usage.chat_id) as chats,
          count(*) as messages,
          count(*) filter (where usage.outcome in ('fallback', 'blocked', 'error')) as failed
        from public.ai_usage_events as usage
        where usage.occurred_at >= since
        group by 1
      ) as messages
      full join (
        select
          (lead.occurred_at at time zone 'Asia/Kolkata')::date as day,
          count(*) filter (where lead.kind = 'enquiry') as enquiries,
          count(*) filter (where lead.kind = 'site_visit') as site_visits
        from public.ai_chat_leads as lead
        where lead.occurred_at >= since
        group by 1
      ) as leads on leads.day = messages.day
    ), '[]'::jsonb),
    'chats', (
      select jsonb_build_object(
        'count', count(*),
        'averageMessages', coalesce(round(avg(chat.messages)::numeric, 1), 0),
        'averageMinutes', coalesce(round(avg(chat.minutes)::numeric, 1), 0)
      )
      from (
        select
          count(*) as messages,
          extract(epoch from max(usage.occurred_at) - min(usage.occurred_at)) / 60 as minutes
        from public.ai_usage_events as usage
        where usage.occurred_at >= since and usage.chat_id is not null
        group by usage.chat_id
      ) as chat
    ),
    'topics', coalesce((
      select jsonb_agg(jsonb_build_object('topic', topic.topic, 'messages', topic.messages)
        order by topic.messages desc, topic.topic)
      from (
        select usage.topic, count(*) as messages
        from public.ai_usage_events as usage
        where usage.occurred_at >= since and usage.topic is not null
        group by usage.topic
        order by 2 desc, 1
        limit 20
      ) as topic
    ), '[]'::jsonb),
    'noMatches', coalesce((
      select jsonb_agg(jsonb_build_object('filters', miss.no_match, 'times', miss.times)
        order by miss.times desc, miss.no_match::text)
      from (
        select usage.no_match, count(*) as times
        from public.ai_usage_events as usage
        where usage.occurred_at >= since and usage.no_match is not null
        group by usage.no_match
        order by 2 desc, usage.no_match::text
        limit 20
      ) as miss
    ), '[]'::jsonb)
  );
end;
$$;

revoke execute on function public.admin_ai_chat_measures() from public, anon;
grant execute on function public.admin_ai_chat_measures() to authenticated, service_role;
