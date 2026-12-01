-- A project lead keeps the account that sent it (ADR-225): submit_project_lead(p_user_id), the hidden column,
-- the guard and my_project_leads().
-- Tests: DB-FN-submit_project_lead-account, DB-PRIV-project_leads-user_id, DB-FN-my_project_leads.
begin;
select plan(20);

insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-4000-8000-0000000000b1', 'builder1@example.test', now()),
  ('00000000-0000-4000-8000-0000000000c1', 'customer1@example.test', now()),
  ('00000000-0000-4000-8000-0000000000c2', 'customer2@example.test', now());
insert into auth.users (id, email, email_confirmed_at)
values ('00000000-0000-4000-8000-0000000000ad', 'support@drizzlemarketings.com', now());
insert into public.user_roles (user_id, role) values ('00000000-0000-4000-8000-0000000000b1', 'builder');
insert into public.builders (id, user_id, email, name) values
  ('00000000-0000-4000-b000-000000000001', '00000000-0000-4000-8000-0000000000b1', 'builder1@example.test', 'Kadal Homes');
insert into public.projects (id, slug, name, builder_id, locality, moderation, published, moderated_at) values
  ('00000000-0000-4000-c000-000000000001', 'kadal-vista', 'Kadal Vista', '00000000-0000-4000-b000-000000000001', 'OMR Navalur', 'approved', true, now()),
  ('00000000-0000-4000-c000-000000000002', 'kadal-bay', 'Kadal Bay', '00000000-0000-4000-b000-000000000001', 'OMR Navalur', 'approved', true, now());

-- Only the server may store a lead, now with the account
select ok(
  has_function_privilege('service_role', 'public.submit_project_lead(text,text,text,text,text,text,text,date,uuid)', 'execute'),
  'the server can call submit_project_lead with the account'
);
select ok(
  not has_function_privilege('authenticated', 'public.submit_project_lead(text,text,text,text,text,text,text,date,uuid)', 'execute')
    and not has_function_privilege('anon', 'public.submit_project_lead(text,text,text,text,text,text,text,date,uuid)', 'execute'),
  'nobody else can call submit_project_lead'
);
select is(
  (select count(*)::int from pg_proc where proname = 'submit_project_lead' and pronamespace = 'public'::regnamespace),
  1,
  'the old eight-argument function is replaced, not kept beside the new one'
);

-- DB-FN-submit_project_lead-account
select ok(
  public.submit_project_lead('kadal-vista', 'enquiry', 'Priya Raman', '919840012345', repeat('a', 40),
    null, 'Is a 3 BHK left?', null, '00000000-0000-4000-8000-0000000000c1') is not null,
  'an enquiry with the account is stored'
);
select is(
  (select user_id from public.project_leads where visitor_hash = repeat('a', 40)),
  '00000000-0000-4000-8000-0000000000c1'::uuid,
  'the lead keeps the account that sent it'
);
select lives_ok(
  $$select public.submit_project_lead('kadal-bay', 'site_visit', 'Priya Raman', '919840012345', repeat('b', 40),
    null, null, ((now() at time zone 'Asia/Kolkata')::date + 3), '00000000-0000-4000-8000-0000000000c1')$$,
  'a site visit with the account is stored'
);
select lives_ok(
  $$select public.submit_project_lead('kadal-vista', 'enquiry', 'Arun Kumar', '919840012346', repeat('c', 40),
    null, null, null, '00000000-0000-4000-8000-0000000000c2')$$,
  'another customer''s enquiry is stored'
);
select lives_ok(
  $$select public.submit_project_lead('kadal-vista', 'enquiry', 'Old Lead', '919840012347', repeat('d', 40))$$,
  'a call with the old arguments still works'
);
select is(
  (select user_id from public.project_leads where visitor_hash = repeat('d', 40)),
  null,
  'a lead sent without an account keeps none'
);
-- The visit is made older than the enquiry, so the newest-first order can be checked.
update public.project_leads set created_at = now() - interval '1 day' where visitor_hash = repeat('b', 40);

-- DB-PRIV-project_leads-user_id: a builder reads what they read before, never the account
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000b1", "role": "authenticated"}', true);
select throws_ok(
  $$select user_id from public.project_leads$$,
  '42501', null, 'a builder cannot read the account of a lead'
);
select throws_ok($$select * from public.project_leads$$, '42501', null, 'nor through select *');
select is(
  (select count(*)::int from public.project_leads),
  4,
  'the builder still sees the leads of their own projects'
);
select lives_ok(
  $$select id, project_id, kind, name, phone, email, message, visit_date, status, visitor_hash, created_at, updated_at
    from public.project_leads$$,
  'the builder still reads every column they read before'
);
select lives_ok(
  $$update public.project_leads set status = 'contacted' where visitor_hash = repeat('a', 40)$$,
  'the builder still changes the status'
);
select is((select count(*)::int from public.my_project_leads()), 0, 'the builder has sent no leads of their own');

-- DB-FN-my_project_leads: the customer reads their own, newest first
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000c1", "role": "authenticated"}', true);
select is((select count(*)::int from public.project_leads), 0, 'a customer still cannot read the table');
select results_eq(
  $$select kind, status, message, project_slug, project_name, visit_date is not null
    from public.my_project_leads()$$,
  $$values ('enquiry'::text, 'contacted'::text, 'Is a 3 BHK left?'::text, 'kadal-vista'::text, 'Kadal Vista'::text, false),
           ('site_visit'::text, 'new'::text, null::text, 'kadal-bay'::text, 'Kadal Bay'::text, true)$$,
  'my_project_leads gives only the customer''s own leads, newest first, with the project'
);
reset role;

-- A project nobody can see any more keeps the row without its name or page
update public.projects set published = false where id = '00000000-0000-4000-c000-000000000002';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000c1", "role": "authenticated"}', true);
select results_eq(
  $$select kind, project_slug, project_name from public.my_project_leads() where kind = 'site_visit'$$,
  $$values ('site_visit'::text, null::text, null::text)$$,
  'a lead on a project that is no longer shown keeps no project name or page'
);
reset role;

-- The account is fixed once stored, even for the admin; deleting the account clears it
-- Defence in depth, as the leads test does: the guard still refuses if a grant were ever widened.
grant update (user_id) on public.project_leads to authenticated;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000ad", "role": "authenticated"}', true);
select throws_ok(
  $$update public.project_leads set user_id = '00000000-0000-4000-8000-0000000000c2' where visitor_hash = repeat('a', 40)$$,
  'P0001', 'project_leads.immutable_columns', 'the guard refuses moving a lead to another account'
);
reset role;
delete from auth.users where id = '00000000-0000-4000-8000-0000000000c2';
select is(
  (select user_id from public.project_leads where visitor_hash = repeat('c', 40)),
  null,
  'deleting the account clears it and keeps the lead'
);

select * from finish();
rollback;
