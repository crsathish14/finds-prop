-- Builder posting, PR 9 (ADR-259): the reports a builder sends when the AI chat goes wrong, the per-builder block and the
-- AI usage numbers. Tests: DB-FN-mask_contact_text, DB-RLS-ai-problem-reports, DB-FN-report_ai_problem,
-- DB-FN-admin_ai_problem_reports, DB-FN-purge_ai_problem_reports, DB-FN-ai-block, DB-FN-admin_builder_ai_usage.
begin;
select plan(47);

insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-4000-8000-0000000000b1', 'builder1@example.test', now()),
  ('00000000-0000-4000-8000-0000000000b2', 'builder2@example.test', now()),
  ('00000000-0000-4000-8000-0000000000c1', 'customer1@example.test', now()),
  ('00000000-0000-4000-8000-0000000000ad', 'support@drizzlemarketings.com', now());
insert into public.user_roles (user_id, role) values
  ('00000000-0000-4000-8000-0000000000b1', 'builder'),
  ('00000000-0000-4000-8000-0000000000b2', 'builder');
insert into public.builders (id, user_id, email, name) values
  ('00000000-0000-4000-b000-000000000001', '00000000-0000-4000-8000-0000000000b1', 'builder1@example.test', 'Kadal Homes'),
  ('00000000-0000-4000-b000-000000000002', '00000000-0000-4000-8000-0000000000b2', 'builder2@example.test', 'Nila Habitats');
insert into public.projects (id, slug, name, builder_id, locality, moderation, published, moderated_at) values
  ('00000000-0000-4000-c000-000000000001', 'kadal-vista', 'Kadal Vista', '00000000-0000-4000-b000-000000000001', 'OMR Navalur', 'approved', true, now()),
  ('00000000-0000-4000-c000-000000000002', 'nila-towers', 'Nila Towers', '00000000-0000-4000-b000-000000000002', 'Adyar', 'approved', true, now());

-- DB-FN-mask_contact_text
select is(
  public.mask_contact_text('write to sales@kadal.example or call 98400 12345 or +91-98400-12345 for 8500000'),
  'write to [email hidden] or call [phone hidden] or [phone hidden] for 8500000',
  'emails and phone numbers are masked, a price is not'
);
select is(
  public.mask_contact_text('எண் ௯௮௪௦௦ ௧௨௩௪௫ ஆகும்'),
  'எண் [phone hidden] ஆகும்',
  'a phone number in Tamil digits is masked too'
);
select is(
  public.mask_contact_text('3 BHK, 1200 to 1450 sqft, G+12, 2027-03'),
  '3 BHK, 1200 to 1450 sqft, G+12, 2027-03',
  'ordinary project figures are left alone'
);

-- DB-RLS-ai-problem-reports
select ok(
  not has_table_privilege('authenticated', 'public.builder_ai_problem_reports', 'select')
    and not has_table_privilege('authenticated', 'public.builder_ai_problem_reports', 'insert')
    and not has_table_privilege('authenticated', 'public.builder_ai_problem_reports', 'update')
    and not has_table_privilege('authenticated', 'public.builder_ai_problem_reports', 'delete')
    and not has_table_privilege('anon', 'public.builder_ai_problem_reports', 'select'),
  'no client role holds any privilege on the reports table'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.builder_ai_problem_reports'::regclass)
    and (select relrowsecurity from pg_class where oid = 'public.builder_ai_blocks'::regclass),
  'row level security is on for both tables'
);
select ok(
  not has_table_privilege('authenticated', 'public.builder_ai_blocks', 'select')
    and not has_table_privilege('authenticated', 'public.builder_ai_blocks', 'insert'),
  'no client role holds any privilege on the blocks table'
);

-- DB-FN-report_ai_problem
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000b1", "role": "authenticated"}', true);
select isnt(
  public.report_ai_problem(p_chat_id => '00000000-0000-4000-9000-0000000000a1', p_project_id => '00000000-0000-4000-c000-000000000001', p_messages => '[{"role":"builder","text":"call me on 98400 12345 or mail raj@kadal.example, 3 BHK in Perungudi"},
      {"role":"ai","text":"Which month is the handover?"}]'::jsonb, p_filled => '{"name":"Kadal Vista","contactPhone":"919840012345","description":"Mail raj@kadal.example","bhkOptions":[3],"amenities":["pool","call 98400 12345"],"price":"8500000"}'::jsonb
  ),
  null,
  'a builder reports a problem with their own project'
);
select throws_ok(
  $$select public.report_ai_problem(p_chat_id => '00000000-0000-4000-9000-0000000000a2', p_project_id => '00000000-0000-4000-c000-000000000002', p_messages => '[{"role":"builder","text":"hello"}]'::jsonb, p_filled => '{}'::jsonb)$$,
  '42501', 'ai_report.not_allowed', 'a builder cannot attach another builder''s project'
);
select throws_ok(
  $$select public.report_ai_problem(p_chat_id => '00000000-0000-4000-9000-0000000000a3', p_project_id => null, p_messages => '[{"role":"system","text":"hello"}]'::jsonb, p_filled => '{}'::jsonb)$$,
  '22023', 'ai_report.bad_input', 'a message must come from the builder or the AI'
);
select throws_ok(
  $$select public.report_ai_problem(p_chat_id => '00000000-0000-4000-9000-0000000000a3', p_project_id => null, p_messages => '[]'::jsonb, p_filled => '{}'::jsonb)$$,
  '22023', 'ai_report.bad_input', 'a report needs at least one message'
);
select throws_ok(
  $$select public.report_ai_problem(p_chat_id => '00000000-0000-4000-9000-0000000000a3', p_project_id => null, p_messages => '[{"role":"builder"}]'::jsonb, p_filled => '{}'::jsonb)$$,
  '22023', 'ai_report.bad_input', 'a message without text is refused'
);
select throws_ok(
  $$select count(*) from public.builder_ai_problem_reports$$,
  '42501', null, 'a builder cannot read the reports table, not even their own'
);

select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000c1", "role": "authenticated"}', true);
select throws_ok(
  $$select public.report_ai_problem(p_chat_id => '00000000-0000-4000-9000-0000000000a4', p_project_id => null, p_messages => '[{"role":"builder","text":"hello"}]'::jsonb, p_filled => '{}'::jsonb)$$,
  '42501', 'ai_report.not_allowed', 'a customer cannot report'
);
reset role;

select is(
  (select count(*) from public.builder_ai_problem_reports)::int, 1, 'one report is stored'
);
select is(
  (select messages -> 0 ->> 'text' from public.builder_ai_problem_reports),
  'call me on [phone hidden] or mail [email hidden], 3 BHK in Perungudi',
  'the builder''s message is masked before it is stored'
);
select is(
  (select filled ->> 'description' from public.builder_ai_problem_reports),
  'Mail [email hidden]',
  'a filled value is masked'
);
select is(
  (select filled -> 'amenities' ->> 1 from public.builder_ai_problem_reports),
  'call [phone hidden]',
  'a filled list is masked'
);
select ok(
  not (select filled ? 'contactPhone' from public.builder_ai_problem_reports),
  'the contact phone box is never stored'
);
select is(
  (select filled -> 'bhkOptions' from public.builder_ai_problem_reports),
  '[3]'::jsonb,
  'figures are kept as they are'
);
select is(
  (select expires_at - created_at from public.builder_ai_problem_reports),
  interval '30 days',
  'a report is kept 30 days'
);

-- The same chat again replaces the report.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000b1", "role": "authenticated"}', true);
select lives_ok(
  $$select public.report_ai_problem(p_chat_id => '00000000-0000-4000-9000-0000000000a1', p_project_id => null, p_messages => '[{"role":"builder","text":"second"}]'::jsonb, p_filled => '{}'::jsonb)$$,
  'reporting the same chat again is accepted'
);
reset role;
select is(
  (select count(*) from public.builder_ai_problem_reports)::int, 1, 'and replaces the first report'
);
select is(
  (select jsonb_array_length(messages) from public.builder_ai_problem_reports), 1, 'with the new messages'
);
-- Put the first version back for the admin tests, with a second builder's report beside it.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000b2", "role": "authenticated"}', true);
select isnt(
  public.report_ai_problem(p_chat_id => '00000000-0000-4000-9000-0000000000b1', p_project_id => '00000000-0000-4000-c000-000000000002', p_messages => '[{"role":"builder","text":"it asked me twice"}]'::jsonb, p_filled => '{"name":"Nila Towers"}'::jsonb),
  null,
  'a second builder reports another chat'
);
reset role;

-- DB-FN-admin_ai_problem_reports
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000b1", "role": "authenticated"}', true);
select throws_ok(
  $$select public.admin_ai_problem_reports(false)$$,
  '42501', 'ai_report.not_allowed', 'a builder cannot read the list'
);
select throws_ok(
  $$select public.admin_review_ai_problem(
      (select id from public.builder_ai_problem_reports limit 1), 'x', true)$$,
  '42501', null, 'a builder cannot review or read ids'
);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000ad", "role": "authenticated"}', true);
select is(
  jsonb_array_length(public.admin_ai_problem_reports(false)), 2, 'the super admin reads both open reports'
);
select is(
  (select r ->> 'builderName' from jsonb_array_elements(public.admin_ai_problem_reports(false)) as r
   where r ->> 'projectName' = 'Nila Towers'),
  'Nila Habitats',
  'the list names the builder and the project'
);
select lives_ok(
  $$select public.admin_review_ai_problem(
      (select (r ->> 'id')::uuid from jsonb_array_elements(public.admin_ai_problem_reports(false)) as r
       where r ->> 'builderName' = 'Nila Habitats'),
      'Asked the same question twice: a prompt fault.', true)$$,
  'the super admin writes a note and resolves a report'
);
select is(
  jsonb_array_length(public.admin_ai_problem_reports(false)), 1, 'a resolved report leaves the open list'
);
select is(
  jsonb_array_length(public.admin_ai_problem_reports(true)), 2, 'and stays in the full list'
);
reset role;
select ok(
  (select resolved_at is not null and resolved_by = '00000000-0000-4000-8000-0000000000ad'
     and admin_note like 'Asked the same%'
   from public.builder_ai_problem_reports where user_id = '00000000-0000-4000-8000-0000000000b2'),
  'the note, the time and the person are stored'
);

-- The builder asks for their report to be deleted at once.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000b1", "role": "authenticated"}', true);
select is(public.delete_my_ai_problem_reports(), 1, 'a builder deletes their own reports at once');
reset role;
select is(
  (select count(*) from public.builder_ai_problem_reports)::int, 1, 'the other builder''s report is untouched'
);

-- DB-FN-purge_ai_problem_reports
insert into public.builder_ai_problem_reports (user_id, chat_id, messages, expires_at) values
  ('00000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-9000-0000000000d1',
   '[{"role":"builder","text":"old"}]', now() - interval '1 minute');
select is(public.purge_ai_problem_reports(), 1, 'the purge deletes a report whose 30 days have passed');
select is(
  (select count(*) from public.builder_ai_problem_reports)::int, 1, 'and keeps one that has not'
);
select ok(
  not has_function_privilege('authenticated', 'public.purge_ai_problem_reports()', 'execute')
    and has_function_privilege('service_role', 'public.purge_ai_problem_reports()', 'execute'),
  'only the system runs the purge'
);
select is(
  (select count(*) from cron.job where jobname = 'ai-problem-purge')::int, 1, 'the purge is scheduled'
);

-- DB-FN-ai-block
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000b1", "role": "authenticated"}', true);
select throws_ok(
  $$select public.admin_set_builder_ai_block('00000000-0000-4000-b000-000000000001', true)$$,
  '42501', 'ai_block.not_allowed', 'a builder cannot block themselves or anyone'
);
select is(public.my_ai_blocked(), false, 'a builder is not blocked by default');
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000ad", "role": "authenticated"}', true);
select lives_ok(
  $$select public.admin_set_builder_ai_block('00000000-0000-4000-b000-000000000001', true)$$,
  'the super admin blocks a builder'
);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000b1", "role": "authenticated"}', true);
select is(public.my_ai_blocked(), true, 'the blocked builder is told they are blocked');
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000b2", "role": "authenticated"}', true);
select is(public.my_ai_blocked(), false, 'another builder is not');
reset role;

-- DB-FN-admin_builder_ai_usage
insert into public.ai_usage_events (request_id, occurred_at, caller, user_id, prompt_version, outcome, limited_by, topic, chat_id, input_tokens, output_tokens) values
  ('t1', now() - interval '1 hour', 'signed_in', '00000000-0000-4000-8000-0000000000b1', 'builder-fill-1', 'answered', null, 'builder_fill', null, 1000, 100),
  ('t2', now() - interval '30 minutes', 'signed_in', '00000000-0000-4000-8000-0000000000b1', 'builder-chat-1', 'answered', null, 'builder_chat', '00000000-0000-4000-9000-0000000000a1', 500, 50),
  ('t3', now() - interval '20 minutes', 'signed_in', '00000000-0000-4000-8000-0000000000b1', 'builder-chat-1', 'limit', 'chat_cap', 'builder_chat', '00000000-0000-4000-9000-0000000000a1', 0, 0),
  ('t4', now() - interval '3 days', 'signed_in', '00000000-0000-4000-8000-0000000000b2', 'builder-fill-1', 'answered', null, 'builder_fill', null, 10, 10);
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000b2", "role": "authenticated"}', true);
select throws_ok(
  $$select public.admin_builder_ai_usage(24)$$, '42501', 'ai_usage.not_allowed', 'a builder cannot read the usage numbers'
);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000ad", "role": "authenticated"}', true);
select is(
  jsonb_array_length(public.admin_builder_ai_usage(24)), 1, 'only people who used the AI in the window are listed'
);
select is(
  (public.admin_builder_ai_usage(24) -> 0 ->> 'calls')::int, 3, 'the calls of the builder are counted'
);
select is(
  public.admin_builder_ai_usage(24) -> 0 -> 'reasons', '{"chat_cap": 1}'::jsonb, 'and the reason a call stopped'
);
reset role;

select * from finish();
rollback;
