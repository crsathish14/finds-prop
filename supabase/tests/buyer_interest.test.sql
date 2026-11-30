-- Buyer interest (ADR-226): points, the opt-in, the notice, the referral lead, the admin's page and the share.
-- Tests: DB-FN-record_interest, DB-CHK-interest-points, DB-PRIV-interest-server-only, DB-FN-set_builder_contact,
-- DB-FN-next_interest_notice, DB-FN-answer_interest_notice, DB-CHK-referral-leads, DB-FN-admin_buyer_interest,
-- DB-FN-admin_share_interest, DB-FN-admin_close_interest, DB-FN-my_interest_shares, DB-FN-run_retention-interest.
-- `now()` is one moment for the whole test, so "an earlier day" is made by writing rows with an older time.
begin;
select plan(59);

-- People: customers c1, c2, c3 (signed in by phone), builder b1, agent a1, private owner o1, builders b3 and b4, admin.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-4000-8000-0000000000c1', '919100000001', now()),
  ('00000000-0000-4000-8000-0000000000c2', '919100000002', now()),
  ('00000000-0000-4000-8000-0000000000c3', '919100000003', now()),
  ('00000000-0000-4000-8000-0000000000e1', '919100000011', now()),
  ('00000000-0000-4000-8000-0000000000f1', '919100000021', now());
insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-4000-8000-0000000000b1', 'builder1@example.test', now()),
  ('00000000-0000-4000-8000-0000000000b3', 'builder3@example.test', now()),
  ('00000000-0000-4000-8000-0000000000b4', 'builder4@example.test', now()),
  ('00000000-0000-4000-8000-0000000000ad', 'support@drizzlemarketings.com', now());
update public.profiles set full_name = 'Priya Raman' where id = '00000000-0000-4000-8000-0000000000c1';
update public.profiles set full_name = 'Arun Kumar' where id = '00000000-0000-4000-8000-0000000000c2';
update public.profiles set full_name = 'Kavya S' where id = '00000000-0000-4000-8000-0000000000c3';
insert into public.user_roles (user_id, role) values
  ('00000000-0000-4000-8000-0000000000b1', 'builder'),
  ('00000000-0000-4000-8000-0000000000b3', 'builder'),
  ('00000000-0000-4000-8000-0000000000b4', 'builder');
insert into public.builders (id, user_id, email, name, kind) values
  ('00000000-0000-4000-b000-000000000001', '00000000-0000-4000-8000-0000000000b1', 'builder1@example.test', 'Kadal Homes', 'builder'),
  ('00000000-0000-4000-b000-0000000000e1', '00000000-0000-4000-8000-0000000000e1', 'agent1@example.test', 'Meena Realty', 'agent'),
  ('00000000-0000-4000-b000-000000000003', '00000000-0000-4000-8000-0000000000b3', 'builder3@example.test', 'Third Homes', 'builder'),
  ('00000000-0000-4000-b000-000000000004', '00000000-0000-4000-8000-0000000000b4', 'builder4@example.test', 'Fourth Homes', 'builder');
insert into public.projects (id, slug, name, builder_id, locality, moderation, published, moderated_at) values
  ('00000000-0000-4000-c000-000000000001', 'kadal-vista', 'Kadal Vista', '00000000-0000-4000-b000-000000000001', 'OMR Navalur', 'approved', true, now()),
  ('00000000-0000-4000-c000-000000000003', 'third-court', 'Third Court', '00000000-0000-4000-b000-000000000003', 'Adyar', 'approved', true, now()),
  ('00000000-0000-4000-c000-000000000004', 'fourth-court', 'Fourth Court', '00000000-0000-4000-b000-000000000004', 'Adyar', 'approved', true, now());
-- h1 is the agent's home, h2 a private owner's, h3 the agent's draft (nobody can see it).
insert into public.properties (
  id, owner_id, status, listing_type, property_type, title, description, price, area_sqft, locality, city, state,
  pincode, address
) values
  ('00000000-0000-4000-9000-000000000001', '00000000-0000-4000-8000-0000000000e1', 'approved', 'sale', 'apartment',
   'Sea view apartment', 'A bright flat near the sea.', 8500000, 950, 'Adyar', 'Chennai', 'Tamil Nadu', '600020', '12 Beach Road'),
  ('00000000-0000-4000-9000-000000000002', '00000000-0000-4000-8000-0000000000f1', 'approved', 'sale', 'villa',
   'Garden villa in Anna Nagar', 'A quiet villa with a garden.', 22500000, 2100, 'Anna Nagar', 'Chennai', 'Tamil Nadu', '600040', '4 Park Street'),
  ('00000000-0000-4000-9000-000000000003', '00000000-0000-4000-8000-0000000000e1', 'draft', 'sale', 'apartment',
   'Draft flat not listed yet', 'Not listed.', 5000000, 700, 'Adyar', 'Chennai', 'Tamil Nadu', '600020', '1 Draft Road');
create temp table home_key as
  select id, short_id from public.properties where id::text like '00000000-0000-4000-9000-00000000000%';
grant select on home_key to authenticated;

-- DB-PRIV-interest-server-only
select ok(
  has_function_privilege('service_role', 'public.record_interest(uuid, jsonb)', 'execute')
    and not has_function_privilege('authenticated', 'public.record_interest(uuid, jsonb)', 'execute')
    and not has_function_privilege('anon', 'public.record_interest(uuid, jsonb)', 'execute'),
  'only the server records points'
);
select ok(
  (select bool_and(relrowsecurity) from pg_class
   where oid in ('public.interest_actions'::regclass, 'public.interest_states'::regclass, 'public.interest_shares'::regclass)),
  'row level security is on for the three tables'
);
select ok(
  not has_table_privilege('authenticated', 'public.interest_actions', 'select')
    and not has_table_privilege('authenticated', 'public.interest_states', 'select')
    and not has_table_privilege('authenticated', 'public.interest_shares', 'select')
    and not has_table_privilege('anon', 'public.interest_actions', 'select'),
  'no client role reads them: builders never see points'
);

-- DB-FN-record_interest
select is(
  public.record_interest('00000000-0000-4000-8000-0000000000c1',
    '[{"kind": "project", "key": "kadal-vista", "action": "details", "source": "chat"},
      {"kind": "project", "key": "kadal-vista", "action": "emi", "source": "chat"}]'),
  2, 'details and EMI for a project are recorded'
);
select results_eq(
  $$select action, points::int from public.interest_actions
    where user_id = '00000000-0000-4000-8000-0000000000c1' and project_id = '00000000-0000-4000-c000-000000000001'
    order by action$$,
  $$values ('details'::text, 1), ('emi'::text, 2)$$,
  'each action has the plan''s points'
);
select is(
  public.record_interest('00000000-0000-4000-8000-0000000000c1',
    '[{"kind": "project", "key": "kadal-vista", "action": "details", "source": "chat"}]'),
  0, 'the same action for the same project in the same moment counts once'
);
select is(
  public.record_interest('00000000-0000-4000-8000-0000000000c1',
    (select jsonb_build_array(jsonb_build_object('kind', 'home', 'key', short_id, 'action', 'page_view', 'source', 'site'))
     from home_key where id = '00000000-0000-4000-9000-000000000003')),
  0, 'a home nobody can see records nothing'
);
select is(
  public.record_interest('00000000-0000-4000-8000-0000000000c1',
    '[{"kind": "project", "key": "no-such-project", "action": "details", "source": "chat"}]'),
  0, 'a project that does not exist records nothing'
);
select throws_ok(
  $$select public.record_interest('00000000-0000-4000-8000-0000000000c1',
    '[{"kind": "project", "key": "kadal-vista", "action": "came_back", "source": "chat"}]')$$,
  '22023', 'interest.bad_item', 'came back is added by the function, never asked for'
);
select throws_ok(
  $$select public.record_interest('00000000-0000-4000-8000-0000000000c1', '{"kind": "project"}')$$,
  '22023', 'interest.bad_items', 'the items must be a list'
);
-- A page opened earlier today (at the start of the India day): once a day.
insert into public.interest_actions (user_id, property_id, action, points, source, created_at) values
  ('00000000-0000-4000-8000-0000000000c2', '00000000-0000-4000-9000-000000000001', 'page_view', 1, 'site',
   date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata');
select is(
  public.record_interest('00000000-0000-4000-8000-0000000000c2',
    (select jsonb_build_array(jsonb_build_object('kind', 'home', 'key', short_id, 'action', 'page_view', 'source', 'site'))
     from home_key where id = '00000000-0000-4000-9000-000000000001')),
  0, 'opening a home''s page counts once a day'
);
-- Saved three days ago: once in 30 days. Came back today: +2 once a day.
insert into public.interest_actions (user_id, project_id, action, points, source, created_at) values
  ('00000000-0000-4000-8000-0000000000c2', '00000000-0000-4000-c000-000000000003', 'saved', 3, 'site', now() - interval '3 days');
select is(
  public.record_interest('00000000-0000-4000-8000-0000000000c2',
    '[{"kind": "project", "key": "third-court", "action": "saved", "source": "site"}]'),
  0, 'saving again within 30 days earns nothing more'
);
select is(
  public.record_interest('00000000-0000-4000-8000-0000000000c2',
    '[{"kind": "project", "key": "third-court", "action": "compare", "source": "site"}]'),
  2, 'coming back on another day adds came back with the new action'
);
select is(
  (select points::int from public.interest_actions
   where user_id = '00000000-0000-4000-8000-0000000000c2' and project_id = '00000000-0000-4000-c000-000000000003'
     and action = 'came_back'),
  2, 'came back is worth 2'
);
select is(
  public.record_interest('00000000-0000-4000-8000-0000000000c2',
    '[{"kind": "project", "key": "third-court", "action": "details", "source": "chat"}]'),
  1, 'came back is added once a day'
);

-- DB-CHK-interest-points
select throws_ok(
  $$insert into public.interest_actions (user_id, project_id, action, points, source)
    values ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-c000-000000000001', 'details', 3, 'chat')$$,
  '23514', null, 'an action cannot carry other points than the plan''s'
);
select throws_ok(
  $$insert into public.interest_actions (user_id, property_id, project_id, action, points, source)
    values ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-9000-000000000001',
            '00000000-0000-4000-c000-000000000001', 'details', 1, 'chat')$$,
  '23514', null, 'an action is about one home or one project, not both'
);

-- DB-CHK-referral-leads
select throws_ok(
  $$insert into public.project_leads (project_id, kind, name, phone)
    values ('00000000-0000-4000-c000-000000000001', 'referral', 'Priya Raman', '919100000001')$$,
  '23514', null, 'a referral lead always has its kind'
);
select throws_ok(
  $$insert into public.enquiries (property_id, user_id, referral_kind, name, phone)
    values ('00000000-0000-4000-9000-000000000001', '00000000-0000-4000-8000-0000000000c1', 'interest', 'Priya Raman', '919100000001')$$,
  '23514', null, 'a home''s referral names no sender account'
);

-- DB-FN-set_builder_contact
create temp table consent_mark as
  select count(*) as total from public.audit_log where action = 'consent.builder_contact';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000c1", "role": "authenticated"}', true);
select is(public.set_builder_contact(true), true, 'a customer turns the opt-in on');
select is(public.set_builder_contact(true), true, 'turning it on again is allowed');
reset role;
select results_eq(
  $$select builder_contact, builder_contact_changed_at is not null from public.profiles
    where id = '00000000-0000-4000-8000-0000000000c1'$$,
  $$values (true, true)$$, 'the profile keeps the opt-in and when it changed'
);
select is(
  (select count(*) from public.audit_log where action = 'consent.builder_contact')
    - (select total from consent_mark),
  1::bigint, 'only a real change is written to the audit log'
);
select is(
  (select diff from public.audit_log where action = 'consent.builder_contact' order by id desc limit 1),
  '{"on": true}'::jsonb, 'the entry holds the new value only'
);
set local role anon;
select throws_ok($$select public.set_builder_contact(true)$$, '42501', null, 'a visitor cannot run it');
reset role;

-- DB-FN-next_interest_notice. c3 has 5 points on Kadal Vista (last an hour ago), 5 on the agent's home (two hours ago)
-- and 6 on the private owner's villa.
insert into public.interest_actions (user_id, property_id, project_id, action, points, source, created_at) values
  ('00000000-0000-4000-8000-0000000000c3', null, '00000000-0000-4000-c000-000000000001', 'saved', 3, 'site', now() - interval '1 hour'),
  ('00000000-0000-4000-8000-0000000000c3', null, '00000000-0000-4000-c000-000000000001', 'compare', 2, 'site', now() - interval '1 hour'),
  ('00000000-0000-4000-8000-0000000000c3', '00000000-0000-4000-9000-000000000001', null, 'saved', 3, 'site', now() - interval '2 hours'),
  ('00000000-0000-4000-8000-0000000000c3', '00000000-0000-4000-9000-000000000001', null, 'emi', 2, 'chat', now() - interval '2 hours'),
  ('00000000-0000-4000-8000-0000000000c3', '00000000-0000-4000-9000-000000000002', null, 'saved', 3, 'site', now() - interval '1 hour'),
  ('00000000-0000-4000-8000-0000000000c3', '00000000-0000-4000-9000-000000000002', null, 'visit_days', 3, 'chat', now() - interval '1 hour');
create temp table notice_mark as
  select count(*) as total from public.audit_log where action = 'consent.call_back';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000c3", "role": "authenticated"}', true);
select results_eq(
  $$select kind, key, name, poster from public.next_interest_notice('{}')$$,
  $$values ('project'::text, 'kadal-vista'::text, 'Kadal Vista'::text, 'builder'::text)$$,
  'the notice is for the home with 5 points whose poster is a builder or an agent, never a private owner''s'
);
select is(
  (select count(*)::int from public.next_interest_notice('{}')),
  0, 'one notice a day'
);
select throws_ok(
  $$select public.answer_interest_notice('home', (select short_id from home_key where id = '00000000-0000-4000-9000-000000000001'), 'not_now')$$,
  'P0002', 'interest.no_notice', 'a home with no notice shown cannot be answered'
);
select lives_ok($$select public.answer_interest_notice('project', 'kadal-vista', 'not_now')$$, 'Not now is kept');
reset role;
select ok(
  (select not_now_count = 1 and paused_until between now() + interval '5 days 23 hours' and now() + interval '6 days 1 hour'
   from public.interest_states
   where user_id = '00000000-0000-4000-8000-0000000000c3' and project_id = '00000000-0000-4000-c000-000000000001'),
  'the first Not now pauses that home 6 days'
);
-- The next day.
update public.interest_states set notice_shown_at = now() - interval '1 day 1 hour'
where user_id = '00000000-0000-4000-8000-0000000000c3';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000c3", "role": "authenticated"}', true);
select is(
  (select count(*)::int from public.next_interest_notice(
    (select array['home:' || short_id] from home_key where id = '00000000-0000-4000-9000-000000000001'))),
  0, 'a home the chat offered in this conversation gets no notice'
);
select results_eq(
  $$select kind, name, poster from public.next_interest_notice('{}')$$,
  $$values ('home'::text, 'Sea view apartment'::text, 'agent'::text)$$,
  'the next day the agent''s home is offered, with the agent named for the thank-you'
);
select lives_ok(
  $$select public.answer_interest_notice('home', (select short_id from home_key where id = '00000000-0000-4000-9000-000000000001'), 'call_back')$$,
  'Call back is kept'
);
reset role;
select ok(
  (select call_back_at = now() and paused_until = now() + interval '30 days'
   from public.interest_states
   where user_id = '00000000-0000-4000-8000-0000000000c3' and property_id = '00000000-0000-4000-9000-000000000001'),
  'Call back pauses that home 30 days'
);
select is(
  (select count(*) from public.audit_log where action = 'consent.call_back') - (select total from notice_mark),
  1::bigint, 'the call back is written to the audit log as the customer''s own yes'
);
-- A second Not now for Kadal Vista, two days later.
update public.interest_states set notice_shown_at = now() - interval '2 days', paused_until = now() - interval '1 minute'
where user_id = '00000000-0000-4000-8000-0000000000c3';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000c3", "role": "authenticated"}', true);
select is((select key from public.next_interest_notice('{}')), 'kadal-vista', 'Kadal Vista is shown again after its pause');
select lives_ok($$select public.answer_interest_notice('project', 'kadal-vista', 'not_now')$$, 'a second Not now');
reset role;
select ok(
  (select not_now_count = 2 and paused_until = now() + interval '30 days'
   from public.interest_states
   where user_id = '00000000-0000-4000-8000-0000000000c3' and project_id = '00000000-0000-4000-c000-000000000001'),
  'the second Not now pauses that home 30 days'
);

-- DB-FN-admin_buyer_interest
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000c1", "role": "authenticated"}', true);
select throws_ok($$select * from public.admin_buyer_interest(false)$$, '42501', 'interest.not_admin', 'a customer cannot read the page');
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000ad", "role": "authenticated"}', true);
select results_eq(
  $$select target_key, builder_name, points, opted_in, call_back_at is not null from public.admin_buyer_interest(false)
    where user_id = '00000000-0000-4000-8000-0000000000c3' order by target_kind, target_key$$,
  $$values ((select short_id from home_key where id = '00000000-0000-4000-9000-000000000001'), 'Meena Realty'::text, 5, false, true),
           ('kadal-vista'::text, 'Kadal Homes'::text, 5, false, false)$$,
  'rows with 3 points or a call back, grouped by builder or agent, without the private owner''s villa'
);
select is(
  (select earned from public.admin_buyer_interest(false)
   where user_id = '00000000-0000-4000-8000-0000000000c3' and target_key = 'kadal-vista'),
  '{"saved": 3, "compare": 2}'::jsonb, 'each row says what earned its points'
);

-- DB-FN-admin_share_interest
select throws_ok(
  $$select public.admin_share_interest('00000000-0000-4000-8000-0000000000c2', 'project', 'third-court', null)$$,
  '42501', 'interest.no_consent', 'without the opt-in or a call back nothing is sent'
);
select ok(
  public.admin_share_interest('00000000-0000-4000-8000-0000000000c1', 'project', 'kadal-vista', 'Wants a 3 BHK') is not null,
  'an opted-in customer is sent to the builder'
);
reset role;
select results_eq(
  $$select kind, referral_kind, name, phone, message, user_id is null from public.project_leads
    where project_id = '00000000-0000-4000-c000-000000000001' and kind = 'referral'$$,
  $$values ('referral'::text, 'interest'::text, 'Priya Raman'::text, '919100000001'::text, 'Wants a 3 BHK'::text, true)$$,
  'the builder gets a "Referred by findsprop" lead with the name, phone and note'
);
select results_eq(
  $$select diff ->> 'referral_kind', (diff ->> 'with_note')::boolean, diff::text !~ 'Priya|919100000001|3 BHK'
    from public.audit_log where action = 'interest.shared' order by id desc limit 1$$,
  $$values ('interest'::text, true, true)$$,
  'the send is in the audit log, with ids and the kind only'
);
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000ad", "role": "authenticated"}', true);
select throws_ok(
  $$select public.admin_share_interest('00000000-0000-4000-8000-0000000000c1', 'project', 'kadal-vista', null)$$,
  '23505', 'interest.already_shared', 'one send per customer per home'
);
select throws_ok(
  $$select public.admin_share_interest('00000000-0000-4000-8000-0000000000c3', 'project', 'kadal-vista', null)$$,
  '42501', 'interest.no_consent', 'Not now is no yes'
);
select ok(
  public.admin_share_interest('00000000-0000-4000-8000-0000000000c3', 'home',
    (select short_id from home_key where id = '00000000-0000-4000-9000-000000000001'), null) is not null,
  'a call back is sent to the agent without the opt-in'
);
reset role;
select results_eq(
  $$select referral_kind, user_id is null, phone from public.enquiries
    where property_id = '00000000-0000-4000-9000-000000000001' and referral_kind is not null$$,
  $$values ('call_back'::text, true, '919100000003'::text)$$,
  'the agent gets it with the home''s enquiries, as a call back'
);
-- c1 also opted in on Third Court and Fourth Court; shares with two other builders this week already.
insert into public.interest_shares (user_id, project_id, builder_id, referral_kind) values
  ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-c000-000000000003', '00000000-0000-4000-b000-000000000003', 'interest');
insert into public.interest_shares (user_id, property_id, builder_id, referral_kind) values
  ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-9000-000000000001', '00000000-0000-4000-b000-0000000000e1', 'interest');
-- c2 opted in, but enquired about Kadal Vista themself yesterday.
update public.profiles set builder_contact = true
where id in ('00000000-0000-4000-8000-0000000000c2', '00000000-0000-4000-8000-0000000000c3');
insert into public.project_leads (project_id, kind, name, phone, user_id, created_at) values
  ('00000000-0000-4000-c000-000000000001', 'enquiry', 'Arun Kumar', '919100000002', '00000000-0000-4000-8000-0000000000c2', now() - interval '1 day');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000ad", "role": "authenticated"}', true);
select throws_ok(
  $$select public.admin_share_interest('00000000-0000-4000-8000-0000000000c1', 'project', 'fourth-court', null)$$,
  'P0001', 'interest.week_limit', 'at most 3 builders or agents per customer per week'
);
select throws_ok(
  $$select public.admin_share_interest('00000000-0000-4000-8000-0000000000c2', 'project', 'kadal-vista', null)$$,
  'P0001', 'interest.enquired_directly', 'a home the customer enquired about directly is not sent'
);
select is(
  (select enquired_at is not null and points >= 0 from public.admin_buyer_interest(false)
   where user_id = '00000000-0000-4000-8000-0000000000c3' and target_key = 'kadal-vista'),
  false, 'a customer who did not enquire shows no direct enquiry'
);
select is(
  (select shared_this_week from public.admin_buyer_interest(false)
   where user_id = '00000000-0000-4000-8000-0000000000c3' and target_key = 'kadal-vista'),
  1, 'the row says how many were shared this week'
);

-- DB-FN-admin_close_interest
select lives_ok(
  $$select public.admin_close_interest('00000000-0000-4000-8000-0000000000c3', 'project', 'kadal-vista', true)$$,
  'Dismiss moves a row to the Closed tab'
);
select is(
  (select count(*)::int from public.admin_buyer_interest(true)
   where user_id = '00000000-0000-4000-8000-0000000000c3' and target_key = 'kadal-vista'),
  1, 'it is in the Closed tab and not the open one'
);
select lives_ok(
  $$select public.admin_close_interest('00000000-0000-4000-8000-0000000000c3', 'project', 'kadal-vista', false)$$,
  'and can be brought back'
);

-- DB-FN-my_interest_shares
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000c3", "role": "authenticated"}', true);
select results_eq(
  $$select target_kind, target_name, live from public.my_interest_shares()$$,
  $$values ('home'::text, 'Sea view apartment'::text, true)$$,
  'a customer sees their own shares only'
);
reset role;

-- DB-FN-run_retention-interest
insert into public.interest_actions (user_id, project_id, action, points, source, created_at) values
  ('00000000-0000-4000-8000-0000000000c2', '00000000-0000-4000-c000-000000000004', 'details', 1, 'chat', now() - interval '31 days'),
  ('00000000-0000-4000-8000-0000000000c2', '00000000-0000-4000-c000-000000000004', 'details', 1, 'chat', now() - interval '29 days');
select ok((public.run_retention() ->> 'interest_actions')::int >= 1, 'the nightly job deletes actions older than 30 days');
select is(
  (select count(*)::int from public.interest_actions
   where user_id = '00000000-0000-4000-8000-0000000000c2' and project_id = '00000000-0000-4000-c000-000000000004'),
  1, 'an action inside the 30 days stays'
);

select * from finish();
rollback;
