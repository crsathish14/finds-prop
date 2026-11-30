-- Saved projects (ADR-227): the same rules as saved homes. Tests: DB-RLS-saved-projects, DB-CON-saved-projects-unique,
-- DB-PRIV-saved-projects.
begin;
select plan(17);

-- c1 and c2 are customers with a verified phone; c3 has no verified phone; ad is the reserved admin; b1 a builder.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-4000-8000-0000000000c1', '919100000001', now()),
  ('00000000-0000-4000-8000-0000000000c2', '919100000002', now());
insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-4000-8000-0000000000c3', 'c3@customers.example', now()),
  ('00000000-0000-4000-8000-0000000000ad', 'support@drizzlemarketings.com', now()),
  ('00000000-0000-4000-8000-0000000000b1', 'a@builders.example', now());
insert into public.user_roles (user_id, role) values ('00000000-0000-4000-8000-0000000000b1', 'builder');
insert into public.builders (id, user_id, email, name, active) values
  ('00000000-0000-4000-b000-000000000001', '00000000-0000-4000-8000-0000000000b1', 'a@builders.example', 'Builder A', true);

-- pr1 is live (approved and published); pr2 is pending.
insert into public.projects (id, slug, name, builder_id, locality, moderation, published, moderated_at) values
  ('00000000-0000-4000-c000-000000000001', 'saved-one', 'Saved One', '00000000-0000-4000-b000-000000000001', 'Adyar', 'approved', true, now());
insert into public.projects (id, slug, name, builder_id, locality, moderation, published) values
  ('00000000-0000-4000-c000-000000000002', 'saved-two', 'Saved Two', '00000000-0000-4000-b000-000000000001', 'Adyar', 'pending', false);

-- The columns a client may write: the project alone; the account comes from the session.
select ok(
  has_column_privilege('authenticated', 'public.saved_projects', 'project_id', 'INSERT'),
  'a signed-in client may write the project'
);
select ok(
  not has_column_privilege('authenticated', 'public.saved_projects', 'user_id', 'INSERT'),
  'a signed-in client may not write the account'
);
select ok(
  not has_table_privilege('authenticated', 'public.saved_projects', 'UPDATE'),
  'a saved project is never changed, only removed'
);

-- Visitors
set local role anon;
select throws_ok($$select * from public.saved_projects$$, '42501', null, 'a visitor cannot read saved projects');
reset role;

-- Customer c1
set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub": "00000000-0000-4000-8000-0000000000c1", "role": "authenticated", "phone": "919100000001"}',
  true
);
select lives_ok(
  $$insert into public.saved_projects (project_id) values ('00000000-0000-4000-c000-000000000001')$$,
  'a signed-in customer can save a live project'
);
select is(
  (select user_id::text from public.saved_projects),
  '00000000-0000-4000-8000-0000000000c1',
  'the account is the session''s own'
);
select throws_ok(
  $$insert into public.saved_projects (project_id) values ('00000000-0000-4000-c000-000000000001')$$,
  '23505',
  null,
  'a project can be saved once'
);
select throws_ok(
  $$insert into public.saved_projects (project_id) values ('00000000-0000-4000-c000-000000000002')$$,
  '42501',
  null,
  'a project that is not live cannot be saved'
);
select throws_ok(
  $$insert into public.saved_projects (user_id, project_id)
    values ('00000000-0000-4000-8000-0000000000c2', '00000000-0000-4000-c000-000000000001')$$,
  '42501',
  null,
  'a client cannot save on behalf of another account'
);
select is((select count(*) from public.saved_projects)::int, 1, 'a customer sees their own saved projects');
reset role;

-- Customer c2
set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub": "00000000-0000-4000-8000-0000000000c2", "role": "authenticated", "phone": "919100000002"}',
  true
);
select is((select count(*) from public.saved_projects)::int, 0, 'saved projects are private to the account');
select lives_ok(
  $$delete from public.saved_projects$$,
  'deleting another account''s saved projects is accepted but matches no rows'
);
reset role;
select is((select count(*) from public.saved_projects)::int, 1, 'the other account''s saved project still exists');

-- Without a verified phone nothing can be saved
set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub": "00000000-0000-4000-8000-0000000000c3", "role": "authenticated"}',
  true
);
select throws_ok(
  $$insert into public.saved_projects (project_id) values ('00000000-0000-4000-c000-000000000001')$$,
  '42501',
  null,
  'saving needs a verified phone'
);

-- The admin reads every saved project
select set_config(
  'request.jwt.claims',
  '{"sub": "00000000-0000-4000-8000-0000000000ad", "role": "authenticated"}',
  true
);
select is((select count(*) from public.saved_projects)::int, 1, 'the admin sees every saved project');

-- The customer removes their own
select set_config(
  'request.jwt.claims',
  '{"sub": "00000000-0000-4000-8000-0000000000c1", "role": "authenticated", "phone": "919100000001"}',
  true
);
select lives_ok($$delete from public.saved_projects$$, 'a customer can remove a saved project');
reset role;
select is((select count(*) from public.saved_projects)::int, 0, 'the saved project is gone');

select * from finish();
rollback;
