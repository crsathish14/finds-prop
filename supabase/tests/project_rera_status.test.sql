-- F04 follow-up: the third RERA state (ADR-253). Tests: DB-TRG-projects-rera-sync, DB-CHK-projects-rera-status,
-- DB-FN-project_form_gaps (applied), DB-FN-submit_project (applied), DB-TRG-projects-rera-number-added,
-- DB-FN-review_rera_number, DB-FN-admin_rera_follow_ups, DB-FN-public_project (rera_status).
begin;
select plan(37);

insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-4000-8000-0000000000ad', 'support@drizzlemarketings.com', now()),
  ('00000000-0000-4000-8000-0000000000b1', 'builder1@example.test', now()),
  ('00000000-0000-4000-8000-0000000000c1', 'customer1@example.test', now());
insert into public.user_roles (user_id, role) values
  ('00000000-0000-4000-8000-0000000000b1', 'builder');
insert into public.builders (id, user_id, email, name, kind) values
  ('00000000-0000-4000-b000-000000000001', '00000000-0000-4000-8000-0000000000b1', 'builder1@example.test', 'Kadal Homes', 'builder');

-- A live, complete `applied` project. The system writes it, so the guards let it through.
create function pg_temp.applied_project(project_slug text) returns void
language sql
as $$
  insert into public.projects (
    slug, name, builder_id, locality, moderation, published, moderated_at,
    project_type, property_type, project_status, price, price_type, rera_status, rera_applied_on
  ) values (
    project_slug, 'Project ' || project_slug, '00000000-0000-4000-b000-000000000001', 'Adyar', 'approved', true, now(),
    'residential', 'apartment', 'ready_to_move', 5000000, 'basic', 'applied', '2026-11-01'
  )
$$;

select pg_temp.applied_project(one) from unnest(array['add-number', 'bad-number', 'more-changed', 'old-app', 'send-back']) as one;

-- DB-TRG-projects-rera-sync
select results_eq(
  $$select rera_applicable, rera_number, rera_not_applicable_reason from public.projects where slug = 'add-number'$$,
  $$values (true, null::text, null::text)$$,
  'applied means RERA applies, so nothing that reads the old column says "not applicable"'
);
insert into public.projects (slug, name, builder_id, locality, rera_applicable, rera_number) values
  ('old-registered', 'Old Registered', '00000000-0000-4000-b000-000000000001', 'Adyar', true,
    'TN/29/Building/0001/2026');
insert into public.projects (slug, name, builder_id, locality, rera_applicable) values
  ('old-without', 'Old Without', '00000000-0000-4000-b000-000000000001', 'Adyar', false);
select results_eq(
  $$select rera_status from public.projects where slug in ('old-registered', 'old-without') order by slug$$,
  $$values ('registered'), ('not_applicable')$$,
  'a writer that gives only the old column gets the matching state'
);
update public.projects set rera_applicable = false, rera_number = null where slug = 'old-registered';
select is(
  (select rera_status from public.projects where slug = 'old-registered'),
  'not_applicable',
  'switching the old column off changes the state'
);
update public.projects set rera_applicable = true where slug = 'old-registered';
select is(
  (select rera_status from public.projects where slug = 'old-registered'),
  'registered',
  'and switching it on again makes it registered'
);

-- DB-CHK-projects-rera-status
select throws_ok(
  $$update public.projects set rera_status = 'pending' where slug = 'old-without'$$,
  '23514', null, 'only the three states exist'
);
select throws_ok(
  $$insert into public.projects (slug, name, builder_id, locality, rera_status, rera_number) values
    ('applied-number', 'Applied Number', '00000000-0000-4000-b000-000000000001', 'Adyar', 'applied',
      'TN/29/Building/0002/2026')$$,
  '23514', 'new row for relation "projects" violates check constraint "projects_rera_applied_number"',
  'an applied project has no number'
);
select throws_ok(
  $$update public.projects set rera_not_applicable_reason = 'Small' where slug = 'add-number'$$,
  '23514', null, 'an applied project gives no reason for not applying'
);
update public.projects set rera_applied_on = '2026-01-01' where slug = 'old-without';
select is(
  (select rera_applied_on from public.projects where slug = 'old-without'),
  null,
  'only an applied project keeps an application date'
);

-- DB-FN-public_project
select is(
  public.public_project('add-number') -> 'project' ->> 'rera_status',
  'applied',
  'the public read gives the state'
);

-- b1 signs in
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000b1", "role": "authenticated"}', true);

select throws_ok(
  $$update public.projects set rera_number_added_at = null where slug = 'add-number'$$,
  '42501', null, 'a builder cannot write the mark the admin reads'
);
select throws_ok(
  $$select public.review_rera_number(gen_random_uuid(), 'checked')$$,
  '42501', 'project.not_allowed', 'a builder cannot review a number'
);
select throws_ok(
  $$select * from public.admin_rera_follow_ups()$$,
  '42501', 'project.not_allowed', 'a builder cannot read the admin''s lists'
);

-- DB-FN-project_form_gaps and DB-FN-submit_project: applied asks for neither a number nor a reason.
insert into public.projects (
  slug, name, locality, moderation, project_type, property_type, project_status, price, price_type, rera_status
) values (
  'draft-applied', 'Draft Applied', 'Adyar', 'draft', 'residential', 'apartment', 'ready_to_move', 5000000, 'basic',
  'applied'
);
select is(
  (select public.project_form_gaps(to_jsonb(project)) from public.my_projects() as project
    where project.slug = 'draft-applied'),
  '{}'::text[],
  'an applied project is complete without a number or a reason'
);
select is(
  (select public.submit_project(id) from public.my_projects() where slug = 'draft-applied'),
  'draft-applied',
  'and can be sent for approval'
);
select lives_ok(
  $$insert into public.projects (
      slug, name, locality, project_type, property_type, project_status, price, price_type, rera_status
    ) values (
      'form-applied', 'Form Applied', 'Adyar', 'residential', 'apartment', 'ready_to_move', 5000000, 'basic', 'applied'
    )$$,
  'the long form can save an applied project'
);
select throws_ok(
  $$update public.projects set rera_status = 'registered' where slug = 'form-applied'$$,
  '23514', 'projects.rera_number_required', 'registered still needs its number'
);
select throws_ok(
  $$update public.projects set rera_status = 'not_applicable' where slug = 'form-applied'$$,
  '23514', 'projects.rera_reason_required', 'not applicable still needs its reason'
);

-- DB-TRG-projects-rera-number-added: the one change that stays approved.
update public.projects
set rera_status = 'registered', rera_applicable = true, rera_number = 'TN/29/Building/0189/2026',
  rera_applied_on = null
where slug = 'add-number';
select results_eq(
  $$select moderation, rera_number_added_at is not null, rera_applied_on is null
    from public.my_projects() where slug = 'add-number'$$,
  $$values ('approved', true, true)$$,
  'adding the awaited number keeps the project approved and marks it'
);
select isnt(public.public_project('add-number'), null, 'and it stays public');

-- A number that fails the pattern goes back to review.
update public.projects set rera_status = 'registered', rera_number = 'TN-12345' where slug = 'bad-number';
select results_eq(
  $$select moderation, rera_number_added_at is null from public.my_projects() where slug = 'bad-number'$$,
  $$values ('pending', true)$$,
  'a number that does not match the pattern goes to pending'
);
-- So does anything changed with it.
update public.projects
set rera_status = 'registered', rera_number = 'TN/29/Building/0190/2026', price = 6000000
where slug = 'more-changed';
select results_eq(
  $$select moderation, rera_number_added_at is null from public.my_projects() where slug = 'more-changed'$$,
  $$values ('pending', true)$$,
  'a number with another change goes to pending'
);
-- The app before this change only types the number.
update public.projects set rera_number = 'TNRERA/29/BLG/0321/2026' where slug = 'old-app';
select results_eq(
  $$select moderation, rera_status, rera_number_added_at is not null from public.my_projects() where slug = 'old-app'$$,
  $$values ('approved', 'registered', true)$$,
  'typing only the awaited number counts the same'
);
update public.projects set rera_status = 'registered', rera_number = 'TN/29/Building/0191/2026' where slug = 'send-back';

-- Any later change of the number is an ordinary edit again.
update public.projects set rera_number = 'TN/29/Building/0192/2026' where slug = 'old-app';
select results_eq(
  $$select moderation, rera_number_added_at is null from public.my_projects() where slug = 'old-app'$$,
  $$values ('pending', true)$$,
  'changing a number already given goes to pending and drops the mark'
);
-- A project that was not approved yet stays in review, with nothing to mark.
update public.projects set rera_status = 'registered', rera_number = 'TN/29/Building/0193/2026'
where slug = 'draft-applied';
select results_eq(
  $$select moderation, rera_number_added_at is null from public.my_projects() where slug = 'draft-applied'$$,
  $$values ('pending', true)$$,
  'a project that was not approved stays in review'
);

reset role;
select is(
  (select count(*)::integer from public.audit_log where action = 'project.rera_number_added'),
  3,
  'each number added without a review is in the audit log'
);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000ad", "role": "authenticated"}', true);

-- DB-FN-admin_rera_follow_ups
select results_eq(
  $$select slug from public.admin_rera_follow_ups() where rera_number_added_at is not null order by slug$$,
  $$values ('add-number'), ('send-back')$$,
  'the numbers to check'
);
select results_eq(
  $$select slug from public.admin_rera_follow_ups() where rera_status = 'applied' order by slug$$,
  $$values ('form-applied')$$,
  'the projects still waiting for a number'
);

-- DB-FN-review_rera_number
select throws_ok(
  $$select public.review_rera_number((select id from public.projects where slug = 'add-number'), 'approve')$$,
  '22023', 'project.bad_action', 'only checked or send_back'
);
select throws_ok(
  $$select public.review_rera_number(gen_random_uuid(), 'checked')$$,
  'P0002', 'project.not_found', 'an unknown project'
);
select is(
  public.review_rera_number((select id from public.admin_rera_follow_ups() where slug = 'add-number'), 'checked'),
  'add-number',
  'the admin marks a number checked'
);
select is(
  public.review_rera_number((select id from public.admin_rera_follow_ups() where slug = 'send-back'), 'send_back'),
  'send-back',
  'or sends the project back'
);
select is(
  (select count(*)::integer from public.admin_rera_follow_ups() where rera_number_added_at is not null),
  0,
  'neither is waiting to be checked'
);
select throws_ok(
  $$select public.review_rera_number(
    (select id from public.admin_rera_follow_ups() where slug = 'form-applied'), 'checked')$$,
  '55000', 'project.not_reviewable', 'a project with no added number has nothing to check'
);

reset role;
select results_eq(
  $$select moderation from public.projects where slug in ('add-number', 'send-back') order by slug$$,
  $$values ('approved'), ('pending')$$,
  'checked stays approved, sent back is pending'
);
select is(public.public_project('send-back'), null, 'a project sent back is off the site');
select is(
  (select count(*)::integer from public.audit_log where action = 'project.rera_number_checked'),
  1,
  'the check is in the audit log'
);

-- A draft is never chased.
insert into public.projects (slug, name, builder_id, locality, moderation, rera_status) values
  ('quiet-draft', 'Quiet Draft', '00000000-0000-4000-b000-000000000001', 'Adyar', 'draft', 'applied');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000ad", "role": "authenticated"}', true);
select is(
  (select count(*)::integer from public.admin_rera_follow_ups() where slug = 'quiet-draft'),
  0,
  'a draft is not in the lists'
);
reset role;

select * from finish();
rollback;
