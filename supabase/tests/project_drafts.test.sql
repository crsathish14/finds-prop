-- F04 follow-up: builder drafts (ADR-252). Tests: DB-TRG-projects-draft-insert, DB-TRG-projects-draft-edit,
-- DB-TRG-projects-reapproval (BR-41 still holds for a project that is not a draft), DB-CHK-projects-draft-checks,
-- DB-FN-project_form_gaps, DB-FN-submit_project, DB-TRG-projects-draft-cap, DB-FN-delete_stale_project_drafts,
-- DB-RLS-projects-draft-delete, DB-RLS-projects-draft-hidden, DB-PRIV-project-drafts.
begin;
select plan(79);

-- ad is the reserved admin; b1, b2 and b3 are signed-in builders (b3 is an agent); b4 only owns rows the system writes;
-- c1 is a customer.
insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-4000-8000-0000000000ad', 'support@drizzlemarketings.com', now()),
  ('00000000-0000-4000-8000-0000000000b1', 'builder1@example.test', now()),
  ('00000000-0000-4000-8000-0000000000b2', 'builder2@example.test', now()),
  ('00000000-0000-4000-8000-0000000000b3', 'agent3@example.test', now()),
  ('00000000-0000-4000-8000-0000000000b4', 'builder4@example.test', now()),
  ('00000000-0000-4000-8000-0000000000c1', 'customer1@example.test', now());
insert into public.user_roles (user_id, role) values
  ('00000000-0000-4000-8000-0000000000b1', 'builder'),
  ('00000000-0000-4000-8000-0000000000b2', 'builder'),
  ('00000000-0000-4000-8000-0000000000b3', 'builder'),
  ('00000000-0000-4000-8000-0000000000b4', 'builder');
insert into public.builders (id, user_id, email, name, kind) values
  ('00000000-0000-4000-b000-000000000001', '00000000-0000-4000-8000-0000000000b1', 'builder1@example.test', 'Kadal Homes', 'builder'),
  ('00000000-0000-4000-b000-000000000002', '00000000-0000-4000-8000-0000000000b2', 'builder2@example.test', 'Nila Habitats', 'builder'),
  ('00000000-0000-4000-b000-000000000003', '00000000-0000-4000-8000-0000000000b3', 'agent3@example.test', 'Thendral Realty', 'agent'),
  ('00000000-0000-4000-b000-000000000004', '00000000-0000-4000-8000-0000000000b4', 'builder4@example.test', 'Alai Constructions', 'builder');

-- A complete project in the given state. The system role writes it, so the cap and the form guard do not apply.
create function pg_temp.new_project(
  project_slug text,
  builder uuid,
  project_moderation text default 'approved',
  is_published boolean default true,
  last_touched timestamptz default now()
) returns uuid
language sql
as $$
  insert into public.projects (
    slug, name, builder_id, locality, moderation, published, moderated_at, rejection_reason,
    project_type, property_type, project_status, price, price_type, rera_not_applicable_reason, updated_at
  ) values (
    project_slug, 'Project ' || project_slug, builder, 'Adyar', project_moderation, is_published,
    case when project_moderation in ('approved', 'rejected') then now() end,
    case when project_moderation = 'rejected' then 'Needs better photos' end,
    'residential', 'apartment', 'ready_to_move', 5000000, 'basic', 'Below the size that needs registration.',
    last_touched
  ) returning id
$$;

-- b1's projects: two live, one pending, two rejected.
select pg_temp.new_project('live-one', '00000000-0000-4000-b000-000000000001');
select pg_temp.new_project('live-two', '00000000-0000-4000-b000-000000000001');
select pg_temp.new_project('pending-one', '00000000-0000-4000-b000-000000000001', 'pending', false);
select pg_temp.new_project('rejected-one', '00000000-0000-4000-b000-000000000001', 'rejected', false);
select pg_temp.new_project('rejected-two', '00000000-0000-4000-b000-000000000001', 'rejected', false);

-- DB-CHK-projects-draft-checks: the three checks that demand a value let a draft leave it empty ...
select lives_ok(
  $$insert into public.projects (slug, name, builder_id, locality, moderation, project_type, property_type)
    values ('s-draft-commercial', 'S Commercial', '00000000-0000-4000-b000-000000000004', 'Adyar', 'draft',
      'commercial', 'office')$$,
  'a draft commercial project may be missing its offer type and its area range'
);
select lives_ok(
  $$insert into public.projects (slug, name, builder_id, locality, moderation, project_status)
    values ('s-draft-new-launch', 'S New Launch', '00000000-0000-4000-b000-000000000004', 'Adyar', 'draft',
      'new_launch')$$,
  'a draft new launch may be missing its possession month'
);
-- ... and a project that is not a draft may not, for anyone, the system included.
select throws_ok(
  $$insert into public.projects (slug, name, builder_id, locality, moderation, project_type, property_type)
    values ('s-pending-plot', 'S Plot', '00000000-0000-4000-b000-000000000004', 'Adyar', 'pending',
      'residential', 'plot')$$,
  '23514', 'new row for relation "projects" violates check constraint "projects_area_for_kind"',
  'a pending plot still needs its area range'
);
select throws_ok(
  $$insert into public.projects (
      slug, name, builder_id, locality, moderation, project_type, property_type, area_min_sqft, area_max_sqft
    ) values (
      's-pending-office', 'S Office', '00000000-0000-4000-b000-000000000004', 'Adyar', 'pending',
      'commercial', 'office', 500, 900
    )$$,
  '23514', 'new row for relation "projects" violates check constraint "projects_offer_type_fits"',
  'a pending commercial project still needs sale or rent'
);
select throws_ok(
  $$insert into public.projects (slug, name, builder_id, locality, moderation, project_status)
    values ('s-pending-launch', 'S Launch', '00000000-0000-4000-b000-000000000004', 'Adyar', 'pending',
      'new_launch')$$,
  '23514', 'new row for relation "projects" violates check constraint "projects_possession_for_status"',
  'a pending new launch still needs its possession month'
);
-- A value that contradicts the project is refused for a draft too.
select throws_ok(
  $$insert into public.projects (
      slug, name, builder_id, locality, moderation, project_type, property_type, area_min_sqft, area_max_sqft
    ) values (
      's-draft-flat-area', 'S Flat', '00000000-0000-4000-b000-000000000004', 'Adyar', 'draft',
      'residential', 'apartment', 500, 900
    )$$,
  '23514', 'new row for relation "projects" violates check constraint "projects_area_for_kind"',
  'a draft apartment may not give an area range'
);
select throws_ok(
  $$insert into public.projects (slug, name, builder_id, locality, moderation, project_status, possession_date)
    values ('s-draft-ready', 'S Ready', '00000000-0000-4000-b000-000000000004', 'Adyar', 'draft',
      'ready_to_move', '2027-03-01')$$,
  '23514', 'new row for relation "projects" violates check constraint "projects_possession_for_status"',
  'a draft ready project may not give a possession month'
);

-- DB-FN-project_form_gaps
select is(
  (select public.project_form_gaps(to_jsonb(project)) from public.projects as project where project.slug = 'live-one'),
  '{}'::text[],
  'a complete project has no gaps'
);
select is(
  (select public.project_form_gaps(to_jsonb(project)) from public.projects as project where project.slug = 's-draft-commercial'),
  array['offer_type', 'project_status', 'price', 'price_type', 'area', 'rera_reason'],
  'the gaps are listed in the order the steps ask for them'
);

-- b1 signs in
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000b1", "role": "authenticated"}', true);

-- DB-TRG-projects-draft-insert
select lives_ok(
  $$insert into public.projects (slug, name, locality, moderation, project_type, property_type)
    values ('draft-one', 'Draft One', 'Adyar', 'draft', 'residential', 'plot')$$,
  'a builder can save a draft that is missing most of the form'
);
select is(
  (select moderation from public.my_projects() where slug = 'draft-one'),
  'draft',
  'the project is a draft'
);
select results_eq(
  $$select published, featured, moderated_at is null, rejection_reason is null
    from public.my_projects() where slug = 'draft-one'$$,
  $$values (false, false, true, true)$$,
  'a draft is not published or featured and carries no moderation fields'
);
select throws_ok(
  $$insert into public.projects (slug, name, locality, moderation, published)
    values ('draft-pub', 'Draft Pub', 'Adyar', 'draft', true)$$,
  '42501', null, 'a builder cannot publish a draft: no grant on the column'
);
select throws_ok(
  $$insert into public.projects (slug, name, locality, moderation)
    values ('draft-approved', 'Draft Approved', 'Adyar', 'approved')$$,
  'P0001', 'projects.initial_values', 'a builder cannot start a project as approved'
);
select throws_ok(
  $$insert into public.projects (slug, name, locality, moderation, builder_id)
    values ('draft-other', 'Draft Other', 'Adyar', 'draft', '00000000-0000-4000-b000-000000000002')$$,
  'P0001', 'projects.builder_mismatch', 'a builder cannot start a draft for another builder'
);
select throws_ok(
  $$insert into public.projects (slug, name, locality, moderation)
    values ('Bad Slug', 'Bad Slug', 'Adyar', 'draft')$$,
  '23514', null, 'a draft still has a slug of lower case words and dashes'
);
select throws_ok(
  $$insert into public.projects (slug, name, locality, moderation, latitude)
    values ('draft-half-pin', 'Draft Half Pin', 'Adyar', 'draft', 13.0)$$,
  '23514', null, 'a draft still keeps latitude and longitude together'
);

-- DB-TRG-projects-draft-edit
select lives_ok(
  $$update public.projects set price = 5000000, description = 'Plots near the sea' where slug = 'draft-one'$$,
  'a builder can edit a draft that is still missing the rest of the form'
);
select is(
  (select moderation from public.my_projects() where slug = 'draft-one'),
  'draft',
  'an edit leaves a draft a draft'
);
select throws_ok(
  $$update public.projects set moderation = 'pending' where slug = 'draft-one'$$,
  '42501', null, 'a builder cannot send a draft on by writing the moderation column'
);
select throws_ok(
  $$update public.projects set builder_id = '00000000-0000-4000-b000-000000000002' where slug = 'draft-one'$$,
  'P0001', 'projects.builder_immutable', 'a draft cannot be given to another builder'
);

-- The long form still inserts a pending project, and the full checks still run for it
select lives_ok(
  $$insert into public.projects (
      slug, name, locality, moderation, project_type, property_type, project_status, price, price_type,
      rera_not_applicable_reason
    ) values (
      'direct-pending', 'Direct Pending', 'Adyar', 'pending', 'residential', 'apartment', 'ready_to_move',
      5000000, 'basic', 'Below the size that needs registration.'
    )$$,
  'a builder can still insert a complete pending project'
);
select throws_ok(
  $$insert into public.projects (slug, name, locality, moderation, project_type, property_type, project_status)
    values ('direct-incomplete', 'Direct Incomplete', 'Adyar', 'pending', 'residential', 'apartment', 'ready_to_move')$$,
  '23514', 'projects.form_incomplete', 'a pending project is still asked for the whole form'
);

-- DB-TRG-projects-reapproval (BR-41): a builder's edit of a project that is not a draft sends it back to review
select lives_ok(
  $$update public.projects set description = 'Now with a clubhouse.' where slug = 'live-two'$$,
  'a builder can edit their approved project'
);
select is(
  (select moderation from public.my_projects() where slug = 'live-two'),
  'pending',
  'BR-41: the edit sent the approved project back to pending'
);
select lives_ok(
  $$update public.projects set description = 'Photos changed.' where slug = 'rejected-one'$$,
  'a builder can edit their rejected project'
);
select results_eq(
  $$select moderation, rejection_reason is null from public.my_projects() where slug = 'rejected-one'$$,
  $$values ('pending'::text, true)$$,
  'BR-41: the edit sent the rejected project back to pending, with its reason cleared'
);

-- DB-TRG-projects-draft-cap: two drafts, however many other projects the builder has
select lives_ok(
  $$insert into public.projects (slug, name, locality, moderation)
    values ('draft-two', 'Draft Two', 'Guindy', 'draft')$$,
  'a second draft fits: pending, approved and rejected projects do not count'
);
select throws_ok(
  $$insert into public.projects (slug, name, locality, moderation)
    values ('draft-three', 'Draft Three', 'Porur', 'draft')$$,
  'P0001', 'projects.draft_limit', 'a third draft is refused'
);
select is(
  (select count(*) from public.my_projects() where moderation = 'draft')::int,
  2,
  'the builder holds two drafts'
);

-- The limit is the setting, not a number in the code
reset role;
update public.app_config set value = '3' where key = 'projects.max_drafts';
set local role authenticated;
select lives_ok(
  $$insert into public.projects (slug, name, locality, moderation)
    values ('draft-three', 'Draft Three', 'Porur', 'draft')$$,
  'with the setting at 3, a third draft fits'
);
select throws_ok(
  $$insert into public.projects (slug, name, locality, moderation)
    values ('draft-four', 'Draft Four', 'Tambaram', 'draft')$$,
  'P0001', 'projects.draft_limit', 'and a fourth does not'
);
reset role;
update public.app_config set value = '2' where key = 'projects.max_drafts';
set local role authenticated;

-- DB-RLS-projects-draft-delete
select lives_ok(
  $$delete from public.projects where slug = 'draft-three'$$,
  'a builder can delete their own draft'
);
select is(
  (select count(*) from public.my_projects() where slug = 'draft-three')::int,
  0,
  'the draft is gone'
);
select lives_ok(
  $$delete from public.projects where slug = 'pending-one'$$,
  'a builder asking to delete a pending project is not an error'
);
select is(
  (select count(*) from public.my_projects() where slug = 'pending-one')::int,
  1,
  'but the pending project is still there: only the admin deletes a project that is not a draft'
);

-- b2 signs in, while b1 holds two drafts
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000b2", "role": "authenticated"}', true);
select lives_ok(
  $$insert into public.projects (
      slug, name, locality, moderation, project_type, property_type, project_status, price, price_type,
      rera_not_applicable_reason
    ) values (
      'b2-draft', 'B2 Draft', 'Guindy', 'draft', 'residential', 'apartment', 'ready_to_move', 6000000, 'basic',
      'Below the size that needs registration.'
    )$$,
  'the cap is per builder: another builder holds no one else''s drafts'
);
select set_config('drafts.b2_draft', (select id::text from public.my_projects() where slug = 'b2-draft'), true);
select lives_ok(
  $$delete from public.projects where slug = 'draft-two'$$,
  'a builder asking to delete another builder''s draft is not an error'
);
select is(
  (select count(*) from public.projects where slug in ('draft-one', 'draft-two'))::int,
  0,
  'another builder cannot see a draft'
);
reset role;
select is(
  (select count(*) from public.projects where slug = 'draft-two')::int,
  1,
  'and the draft is still there: only its builder deletes it'
);

-- The admin writes a draft for b2, which counts in b2's two
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000ad", "role": "authenticated"}', true);
select lives_ok(
  $$insert into public.projects (
      slug, name, builder_id, locality, moderation, project_type, property_type, project_status, price, price_type,
      rera_not_applicable_reason
    ) values (
      'admin-made', 'Admin Made', '00000000-0000-4000-b000-000000000002', 'Porur', 'draft', 'residential',
      'apartment', 'ready_to_move', 7000000, 'basic', 'Below the size that needs registration.'
    )$$,
  'the admin can start a draft for a builder'
);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000b2", "role": "authenticated"}', true);
select throws_ok(
  $$insert into public.projects (slug, name, locality, moderation)
    values ('b2-third', 'B2 Third', 'Adyar', 'draft')$$,
  'P0001', 'projects.draft_limit', 'the cap counts every draft of the builder, whoever started it'
);

-- DB-FN-submit_project
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000b1", "role": "authenticated"}', true);
select throws_ok(
  $$select public.submit_project(current_setting('drafts.b2_draft')::uuid)$$,
  'P0002', 'project.not_found', 'a builder cannot send another builder''s draft: it looks like no project'
);
select throws_ok(
  $$select public.submit_project((select id from public.my_projects() where slug = 'draft-one'))$$,
  '23514', 'project.incomplete', 'a draft that is missing fields is refused'
);
do $do$
declare
  detail text;
begin
  perform public.submit_project((select id from public.my_projects() where slug = 'draft-one'));
exception when others then
  get stacked diagnostics detail = pg_exception_detail;
  perform set_config('drafts.detail', detail, true);
end
$do$;
select is(
  current_setting('drafts.detail'),
  'project_status,price_type,area,plot_status,rera_reason',
  'the error names the missing fields'
);
select is(
  (select moderation from public.my_projects() where slug = 'draft-one'),
  'draft',
  'a refused draft stays a draft'
);
select lives_ok(
  $$update public.projects
    set project_status = 'ready_to_move', price_type = 'per_sqft', area_min_sqft = 1200, area_max_sqft = 2400,
        plot_status = 'ready_to_build', rera_not_applicable_reason = 'Below the size that needs registration.'
    where slug = 'draft-one'$$,
  'the builder fills in the rest of the draft'
);
select is(
  (select public.submit_project((select id from public.my_projects() where slug = 'draft-one'))),
  'draft-one',
  'submit_project gives back the slug'
);
select is(
  (select moderation from public.my_projects() where slug = 'draft-one'),
  'pending',
  'the draft is now pending'
);
select throws_ok(
  $$select public.submit_project((select id from public.my_projects() where slug = 'draft-one'))$$,
  '55000', 'project.not_submittable', 'a pending project cannot be sent again'
);
select throws_ok(
  $$select public.submit_project((select id from public.my_projects() where slug = 'live-one'))$$,
  '55000', 'project.not_submittable', 'an approved project cannot be sent'
);
select is(
  (select public.submit_project((select id from public.my_projects() where slug = 'rejected-two'))),
  'rejected-two',
  'a rejected project can be sent again'
);
select results_eq(
  $$select moderation, rejection_reason is null from public.my_projects() where slug = 'rejected-two'$$,
  $$values ('pending'::text, true)$$,
  'it is pending, with its reason cleared'
);

-- b2 sends their own draft, and the admin sends the one they made
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000b2", "role": "authenticated"}', true);
select is(
  (select public.submit_project((select id from public.my_projects() where slug = 'b2-draft'))),
  'b2-draft',
  'a builder can send their own complete draft'
);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000ad", "role": "authenticated"}', true);
select is(
  (select public.submit_project((select id from public.admin_projects() where slug = 'admin-made'))),
  'admin-made',
  'the admin can send a draft they made for a builder'
);
select is(
  (select moderation from public.admin_projects() where slug = 'admin-made'),
  'pending',
  'it goes to pending, as a builder''s would'
);

-- The wrong role
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000c1", "role": "authenticated"}', true);
select throws_ok(
  $$select public.submit_project((select id from public.projects where slug = 'live-one'))$$,
  '42501', 'project.not_allowed', 'a customer cannot send a project'
);
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role": "anon"}', true);
select throws_ok(
  $$select public.submit_project('00000000-0000-4000-c000-000000000001')$$,
  '42501', null, 'a visitor cannot run submit_project'
);
reset role;

-- An agent holds the builder role: the same rules
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000b3", "role": "authenticated"}', true);
select lives_ok(
  $$insert into public.projects (
      slug, name, locality, moderation, project_type, property_type, project_status, price, price_type,
      rera_not_applicable_reason
    ) values (
      'agent-draft', 'Agent Draft', 'Adyar', 'draft', 'residential', 'apartment', 'ready_to_move', 4500000, 'basic',
      'Below the size that needs registration.'
    )$$,
  'an agent can save a draft'
);
select is(
  (select public.submit_project((select id from public.my_projects() where slug = 'agent-draft'))),
  'agent-draft',
  'and send it'
);

-- The admin's queue never shows a draft, and the admin's list does
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000ad", "role": "authenticated"}', true);
select throws_ok(
  $$select * from public.moderate_project((select id from public.admin_projects() where slug = 'draft-two'), 'approve')$$,
  '55000', 'project.not_reviewable', 'the admin cannot approve a draft'
);
select throws_ok(
  $$select * from public.moderate_project((select id from public.admin_projects() where slug = 'draft-two'), 'reject')$$,
  '55000', 'project.not_reviewable', 'or reject one: it is not in the approval queue'
);
select is(
  (select moderation from public.admin_projects() where slug = 'draft-two'),
  'draft',
  'admin_projects lists the draft with its state'
);
select is(
  (select moderation from public.admin_project_overview() where slug = 'draft-two'),
  'draft',
  'so does the admin''s overview'
);
reset role;

-- DB-RLS-projects-draft-hidden: draft-two is b1's draft that is never sent
select is(
  (select public.project_is_live((select id from public.projects where slug = 'draft-two'))),
  false,
  'a draft is not live'
);
set local role anon;
select set_config('request.jwt.claims', '{"role": "anon"}', true);
select is(
  (select public.public_project('draft-two')),
  null::jsonb,
  'a visitor cannot open a draft'
);
select is(
  (select count(*) from public.sitemap_entries('projects') where slug = 'draft-two')::int,
  0,
  'a draft is not in the sitemap'
);
select is(
  (select count(*) from public.sitemap_entries('projects') where slug = 'live-one')::int,
  1,
  'a live project is'
);
select is(
  (select count(*) from jsonb_array_elements(public.home_projects('newest')) as item where item ->> 'slug' = 'draft-two')::int,
  0,
  'a draft is not on the home page'
);
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000c1", "role": "authenticated"}', true);
select is(
  (select count(*) from public.projects where slug = 'draft-two')::int,
  0,
  'a signed-in customer cannot read a draft'
);
select is(
  position('draft-two' in public.live_project_list()::text),
  0,
  'a draft is not in the project list'
);
select ok(
  position('live-one' in public.live_project_list()::text) > 0,
  'a live project is'
);

-- DB-PRIV-project-drafts: who may run what
select throws_ok(
  $$select public.delete_stale_project_drafts()$$,
  '42501', null, 'a signed-in person cannot run the cleanup'
);
reset role;
select ok(
  has_function_privilege('authenticated', 'public.submit_project(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.submit_project(uuid)', 'execute'),
  'signed-in people can run submit_project and visitors cannot'
);
select ok(
  has_function_privilege('service_role', 'public.delete_stale_project_drafts()', 'execute')
  and not has_function_privilege('authenticated', 'public.delete_stale_project_drafts()', 'execute')
  and not has_function_privilege('anon', 'public.delete_stale_project_drafts()', 'execute'),
  'only the system runs the cleanup'
);

-- DB-FN-delete_stale_project_drafts: drafts untouched for over 3 months go; nothing else does
select pg_temp.new_project('stale-draft-a', '00000000-0000-4000-b000-000000000004', 'draft', false, now() - interval '4 months');
select pg_temp.new_project('stale-draft-b', '00000000-0000-4000-b000-000000000004', 'draft', false, now() - interval '5 months');
select pg_temp.new_project('stale-draft-lead', '00000000-0000-4000-b000-000000000004', 'draft', false, now() - interval '4 months');
select pg_temp.new_project('recent-draft', '00000000-0000-4000-b000-000000000004', 'draft', false, now() - interval '2 months');
select pg_temp.new_project('stale-pending', '00000000-0000-4000-b000-000000000004', 'pending', false, now() - interval '4 months');
select pg_temp.new_project('stale-approved', '00000000-0000-4000-b000-000000000004', 'approved', true, now() - interval '6 months');
select pg_temp.new_project('stale-rejected', '00000000-0000-4000-b000-000000000004', 'rejected', false, now() - interval '4 months');
insert into public.project_leads (project_id, kind, name, phone)
select id, 'enquiry', 'Arjun Menon', '9841055512' from public.projects where slug = 'stale-draft-lead';
select is(
  public.delete_stale_project_drafts(),
  2,
  'the two drafts untouched for over three months are deleted'
);
select results_eq(
  $$select slug from public.projects where slug like 'stale-%' or slug = 'recent-draft' order by slug$$,
  $$values ('recent-draft'), ('stale-approved'), ('stale-draft-lead'), ('stale-pending'), ('stale-rejected')$$,
  'a recent draft, a draft with a lead and every project that is not a draft stay'
);
select is(
  (select count(*) from public.projects where slug in ('draft-two', 's-draft-commercial', 's-draft-new-launch'))::int,
  3,
  'drafts touched today stay'
);
select is(
  public.delete_stale_project_drafts(),
  0,
  'a second run finds nothing'
);

select * from finish();
rollback;
