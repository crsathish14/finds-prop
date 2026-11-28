-- AI chat measures (AI upgrade piece E, 29 Nov 2026). Tests: DB-CHK-ai-usage-topic, DB-CHK-ai-usage-no-match,
-- DB-RLS-ai-chat-leads-denied, DB-CHK-ai-chat-leads-kind, DB-FN-admin_ai_chat_measures. Fictional data only.
begin;
select plan(14);

-- ad is the reserved admin, c1 a customer.
insert into auth.users (id, email, email_confirmed_at)
values ('00000000-0000-4000-8000-0000000000ad', 'support@drizzlemarketings.com', now());
insert into auth.users (id, phone, phone_confirmed_at)
values ('00000000-0000-4000-8000-0000000000c1', '919100000001', now());

set local role service_role;

-- DB-CHK-ai-usage-topic: a topic is one snake_case word.
select lives_ok(
  $$insert into public.ai_usage_events (request_id, occurred_at, caller, visitor_hash, prompt_version, outcome, chat_id, topic, no_match)
    values ('req-m1', now(), 'anonymous', repeat('a', 40), 'v1', 'answered',
      '00000000-0000-4000-8000-00000000c4a1', 'project_search',
      '{"tool": "search_projects", "locality": "Porur", "bhk": 3, "maxPrice": 8000000}')$$,
  'a message with a chat id, a topic and the filters of a search that found nothing goes in'
);
select throws_ok(
  $$insert into public.ai_usage_events (request_id, occurred_at, caller, visitor_hash, prompt_version, outcome, topic)
    values ('req-m2', now(), 'anonymous', repeat('a', 40), 'v1', 'answered', 'homes near me please')$$,
  '23514', null, 'a topic with spaces is refused'
);

-- DB-CHK-ai-usage-no-match: only the filter keys, short; never a sentence.
select throws_ok(
  $$insert into public.ai_usage_events (request_id, occurred_at, caller, visitor_hash, prompt_version, outcome, no_match)
    values ('req-m3', now(), 'anonymous', repeat('a', 40), 'v1', 'answered', '{"message": "my phone is 98400"}')$$,
  '23514', null, 'a failed search with any other key is refused'
);
select throws_ok(
  $$insert into public.ai_usage_events (request_id, occurred_at, caller, visitor_hash, prompt_version, outcome, no_match)
    values ('req-m4', now(), 'anonymous', repeat('a', 40), 'v1', 'answered', jsonb_build_object('locality', repeat('x', 700)))$$,
  '23514', null, 'a failed search that is too long is refused'
);
select throws_ok(
  $$insert into public.ai_usage_events (request_id, occurred_at, caller, visitor_hash, prompt_version, outcome, no_match)
    values ('req-m5', now(), 'anonymous', repeat('a', 40), 'v1', 'answered', '["Porur"]')$$,
  '23514', null, 'a failed search that is not an object is refused'
);

-- DB-CHK-ai-chat-leads-kind
select lives_ok(
  $$insert into public.ai_chat_leads (kind, chat_id, proposal_id) values
    ('enquiry', '00000000-0000-4000-8000-00000000c4a1', 'proposal-1'), ('site_visit', null, 'proposal-2')$$,
  'the server records an enquiry and a site visit from the chat'
);
select throws_ok(
  $$insert into public.ai_chat_leads (kind, proposal_id) values ('call', 'proposal-3')$$,
  '23514', null, 'a lead of another kind is refused'
);
select throws_ok(
  $$insert into public.ai_chat_leads (kind, proposal_id) values ('enquiry', 'proposal-1')$$,
  '23505', null, 'the same proposal counts once'
);
reset role;

-- DB-RLS-ai-chat-leads-denied: no client reads or writes the chat leads.
select ok(
  (select relrowsecurity from pg_class where oid = 'public.ai_chat_leads'::regclass),
  'row level security is on for the chat leads'
);
select ok(
  not has_table_privilege('anon', 'public.ai_chat_leads', 'select')
    and not has_table_privilege('authenticated', 'public.ai_chat_leads', 'select')
    and not has_table_privilege('authenticated', 'public.ai_chat_leads', 'insert'),
  'no client role reads or writes the chat leads'
);

-- DB-FN-admin_ai_chat_measures
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000c1", "role": "authenticated"}', true);
select throws_ok(
  $$select public.admin_ai_chat_measures()$$, '42501', null, 'a customer cannot read the chat measures'
);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000ad", "role": "authenticated"}', true);
select is(
  (public.admin_ai_chat_measures() -> 'days' -> -1 ->> 'enquiries')::int, 1,
  'the admin sees today''s enquiry from the chat'
);
select is(
  public.admin_ai_chat_measures() -> 'topics' -> 0 ->> 'topic', 'project_search',
  'the admin sees the topics'
);
select is(
  public.admin_ai_chat_measures() -> 'noMatches' -> 0 -> 'filters' ->> 'locality', 'Porur',
  'the admin sees the failed searches by their filters'
);
reset role;
select set_config('request.jwt.claims', '', true);

select * from finish();
rollback;
