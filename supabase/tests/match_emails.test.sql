-- Daily emails of new matches (ADR-250). Tests: DB-PRIV-match-emails, DB-FN-buyer-match-emails-answer,
-- DB-FN-match-email-recipients, DB-FN-match-emails-sent, DB-FN-match-emails-stop, DB-FN-arm-match-emails.
begin;
select plan(32);

-- c1 has a verified email; c2 has only a phone; c3 has an email that is not confirmed; c4 never agreed to be remembered.
insert into auth.users (id, email, email_confirmed_at, phone, phone_confirmed_at) values
  ('00000000-0000-4000-8000-0000000000c1', 'buyer.one@example.test', now(), '919100000001', now()),
  ('00000000-0000-4000-8000-0000000000c4', 'buyer.four@example.test', now(), '919100000004', now());
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-4000-8000-0000000000c2', '919100000002', now());
insert into auth.users (id, email, phone, phone_confirmed_at) values
  ('00000000-0000-4000-8000-0000000000c3', 'buyer.three@example.test', '919100000003', now());
insert into public.customer_search_needs (user_id, consented_at, areas, city, kinds, budget_max, deal, skipped, liked)
values
  ('00000000-0000-4000-8000-0000000000c1', now(), array['Porur'], 'Chennai', array['plot'], 4000000, 'sale',
   array['home:skip1'], array['project:liked-one']),
  ('00000000-0000-4000-8000-0000000000c2', now(), array['Velachery'], 'Chennai', '{}', null, 'rent', '{}', '{}'),
  ('00000000-0000-4000-8000-0000000000c3', now(), array['Anna Nagar'], 'Chennai', '{}', null, null, '{}', '{}');
insert into public.customer_search_needs (user_id, declined_at) values
  ('00000000-0000-4000-8000-0000000000c4', now());

-- DB-PRIV-match-emails: who may run what.
select ok(
  has_function_privilege('authenticated', 'public.buyer_match_emails_answer(boolean)', 'execute')
  and not has_function_privilege('anon', 'public.buyer_match_emails_answer(boolean)', 'execute'),
  'a signed-in customer may answer the question; a visitor may not'
);
select ok(
  not has_function_privilege('authenticated', 'public.match_email_recipients(uuid, integer)', 'execute')
  and not has_function_privilege('anon', 'public.match_email_recipients(uuid, integer)', 'execute')
  and has_function_privilege('service_role', 'public.match_email_recipients(uuid, integer)', 'execute'),
  'only the service role reads the recipients'
);
select ok(
  not has_function_privilege('authenticated', 'public.match_emails_stop(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.match_emails_stop(uuid)', 'execute')
  and has_function_privilege('service_role', 'public.match_emails_stop(uuid)', 'execute'),
  'only the service role stops the emails for a link'
);
select ok(
  not has_function_privilege('authenticated', 'public.match_emails_sent(uuid)', 'execute')
  and has_function_privilege('service_role', 'public.match_emails_sent(uuid)', 'execute'),
  'only the service role marks an email sent'
);
select ok(
  not has_function_privilege('authenticated', 'public.arm_match_emails()', 'execute')
  and not has_function_privilege('authenticated', 'public.disarm_match_emails()', 'execute')
  and has_function_privilege('service_role', 'public.arm_match_emails()', 'execute'),
  'a signed-in user cannot arm or disarm the job'
);

-- DB-FN-buyer-match-emails-answer
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000c1", "role": "authenticated"}', true);
select throws_ok(
  $$select public.buyer_match_emails_answer(null)$$,
  '22023', 'match_emails.bad_answer', 'an answer must be yes or no'
);
select is(public.buyer_match_emails_answer(true), 'on', 'a remembered buyer with a verified email turns them on');
select ok((select email_matches from public.customer_search_needs), 'and the row says so');
select throws_ok(
  $$update public.customer_search_needs set email_matches = false$$,
  '42501', null, 'a customer cannot change the setting directly'
);
select is(public.buyer_match_emails_answer(false), 'off', 'they turn them off again');
select ok(
  (select not email_matches and match_emails_declined_at is not null from public.customer_search_needs),
  'off keeps the day, so the question waits'
);
select is(public.buyer_match_emails_answer(true), 'on', 'and on again clears the day');

reset role;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000c2", "role": "authenticated"}', true);
set local role authenticated;
select is(public.buyer_match_emails_answer(true), 'no_email', 'without an email nothing changes');
select ok(not (select email_matches from public.customer_search_needs), 'and the emails stay off');

reset role;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000c3", "role": "authenticated"}', true);
set local role authenticated;
select is(public.buyer_match_emails_answer(true), 'no_email', 'an email that is not confirmed is no email');

reset role;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000c4", "role": "authenticated"}', true);
set local role authenticated;
select is(
  public.buyer_match_emails_answer(true), 'not_remembered', 'a buyer who said no to being remembered cannot turn them on'
);

reset role;
select set_config('request.jwt.claims', '{"role": "anon"}', true);
select throws_ok(
  $$select public.buyer_match_emails_answer(true)$$,
  '42501', 'match_emails.not_signed_in', 'nobody signed in, nothing changes'
);
select throws_ok(
  $$update public.customer_search_needs set email_matches = true
    where user_id = '00000000-0000-4000-8000-0000000000c4'$$,
  '23514', null, 'the emails can never be on without the memory consent'
);

-- DB-FN-match-email-recipients
reset role;
select is(
  (select string_agg(user_id::text, ',') from public.match_email_recipients()),
  '00000000-0000-4000-8000-0000000000c1',
  'only the opted-in buyer with a verified email is listed'
);
select is(
  (select row(email, areas, city, kinds, budget_max, deal, leave_out)::text from public.match_email_recipients()),
  row('buyer.one@example.test', array['Porur'], 'Chennai', array['plot'], 4000000::bigint, 'sale',
      array['home:skip1', 'project:liked-one'])::text,
  'with the needs as filters and the skipped and liked keys to leave out'
);
select ok(
  (select since between now() - interval '1 day 1 minute' and now() - interval '23 hours'
   from public.match_email_recipients()),
  'new listings count from one day ago'
);
select is(
  (select count(*)::int from public.match_email_recipients('00000000-0000-4000-8000-0000000000c1', 10)),
  0,
  'the next page starts after the last id'
);

-- DB-FN-match-emails-sent
select lives_ok(
  $$select public.match_emails_sent('00000000-0000-4000-8000-0000000000c1')$$, 'the job marks an email sent'
);
select ok(
  (select since >= now() - interval '1 minute' from public.match_email_recipients()),
  'a second run the same night counts from the email just sent'
);

-- DB-FN-match-emails-stop
select is(public.match_emails_stop('00000000-0000-4000-8000-0000000000c1'), true, 'the stop link turns them off');
select is((select count(*)::int from public.match_email_recipients()), 0, 'and the buyer is no longer listed');
select ok(
  exists (
    select 1 from public.audit_log
    where action = 'consent.match_emails_stop' and entity_id = '00000000-0000-4000-8000-0000000000c1'
  ),
  'the stop is in the audit log'
);
select is(public.match_emails_stop('00000000-0000-4000-8000-0000000000c1'), false, 'a second press changes nothing');

-- DB-FN-arm-match-emails: same pattern as the media sweep
select throws_ok(
  $$select public.arm_match_emails()$$,
  'P0001', 'match_emails.not_configured', 'arming needs the public URL and the job token to be set'
);
insert into public.app_config (key, value) values ('app.public_url', 'https://dev.example.test');
insert into public.internal_cron_tokens (name, token)
values ('match_emails', 'test-token-not-real-0123456789abcdef');
select lives_ok($$select public.arm_match_emails()$$, 'arming schedules the daily job');
select lives_ok($$select public.arm_match_emails()$$, 'arming twice replaces the job');
select is((select count(*)::int from cron.job where jobname = 'match-emails'), 1, 'there is one daily job');

select * from finish();
rollback;
