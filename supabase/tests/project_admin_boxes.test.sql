-- F04 follow-up: the page title and the meta description of a project are the admin's alone (builder posting plan,
-- PR 5 follow-up, ADR-256). Tests: DB-TRG-projects-seo-admin-only, DB-TRG-projects-seo-insert,
-- DB-FN-save_project_price_trends-admin-only, DB-TRG-projects-form-admin-only-draft.
begin;
select plan(14);

insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-4000-8000-0000000000ad', 'support@drizzlemarketings.com', now()),
  ('00000000-0000-4000-8000-0000000000b1', 'builder1@example.test', now());
insert into public.user_roles (user_id, role) values
  ('00000000-0000-4000-8000-0000000000b1', 'builder');
insert into public.builders (id, user_id, email, name, kind) values
  ('00000000-0000-4000-b000-000000000001', '00000000-0000-4000-8000-0000000000b1', 'builder1@example.test', 'Kadal Homes', 'builder');

-- One incomplete draft and one live project of the builder, with a page title the admin gave it. The system role writes
-- them.
insert into public.projects (id, slug, name, builder_id, locality, moderation, published, moderated_at, seo_title)
values
  ('00000000-0000-4000-c000-000000000001', 'kadal-draft', 'Kadal Draft', '00000000-0000-4000-b000-000000000001', 'Adyar', 'draft', false, null, null),
  ('00000000-0000-4000-c000-000000000002', 'kadal-live', 'Kadal Live', '00000000-0000-4000-b000-000000000001', 'Adyar', 'approved', true, now(), 'Kadal Live, Adyar');
insert into public.forms (id, name, slug, kind)
values ('00000000-0000-4000-f100-000000000001', 'Launch form', 'launch-form', 'enquiry');

-- The builder
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000b1", "role": "authenticated"}', true);

select throws_ok(
  $$update public.projects set seo_title = 'My own title' where id = '00000000-0000-4000-c000-000000000001'$$,
  'P0001', 'projects.seo_admin_only', 'a builder cannot give a draft a page title'
);
select throws_ok(
  $$update public.projects set seo_description = 'My own description' where id = '00000000-0000-4000-c000-000000000001'$$,
  'P0001', 'projects.seo_admin_only', 'a builder cannot give a draft a meta description'
);
select throws_ok(
  $$update public.projects set seo_title = 'Changed' where id = '00000000-0000-4000-c000-000000000002'$$,
  'P0001', 'projects.seo_admin_only', 'a builder cannot change the page title of a live project'
);
select throws_ok(
  $$update public.projects set seo_title = null where id = '00000000-0000-4000-c000-000000000002'$$,
  'P0001', 'projects.seo_admin_only', 'a builder cannot clear the page title either'
);
select throws_ok(
  $$update public.projects set form_id = '00000000-0000-4000-f100-000000000001'
    where id = '00000000-0000-4000-c000-000000000001'$$,
  'P0001', 'projects.form_admin_only', 'a builder cannot pick the enquiry form of a draft'
);
select throws_ok(
  $$select public.save_project_price_trends('00000000-0000-4000-c000-000000000001', '[{"month":"2026-10-01","price_per_sqft":6200}]'::jsonb)$$,
  '42501', 'project_price_trends.not_allowed', 'a builder cannot save price trends'
);
select throws_ok(
  $$insert into public.projects (slug, name, locality, moderation, seo_title)
    values ('with-title', 'With Title', 'Adyar', 'draft', 'A title')$$,
  'P0001', 'projects.initial_values', 'a builder cannot start a project with a page title'
);
select lives_ok(
  $$update public.projects set name = 'Kadal Draft Two', seo_title = null
    where id = '00000000-0000-4000-c000-000000000001'$$,
  'a builder still edits a draft, the page title left as it was'
);
select lives_ok(
  $$update public.projects set locality = 'Besant Nagar', seo_title = 'Kadal Live, Adyar'
    where id = '00000000-0000-4000-c000-000000000002'$$,
  'a builder still edits a live project when the page title is the one it has'
);
reset role;

-- The admin
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000ad", "role": "authenticated"}', true);

select lives_ok(
  $$update public.projects
    set slug = 'kadal-draft-omr', seo_title = 'Kadal Draft, OMR', seo_description = 'Apartments by the sea.',
      form_id = '00000000-0000-4000-f100-000000000001'
    where id = '00000000-0000-4000-c000-000000000001'$$,
  'the admin saves the Admin step on a draft that has almost nothing else'
);
select lives_ok(
  $$select public.save_project_price_trends('00000000-0000-4000-c000-000000000001', '[{"month":"2026-10-01","price_per_sqft":6200}]'::jsonb)$$,
  'the admin saves price trends on that draft'
);
reset role;

select results_eq(
  $$select slug, seo_title, seo_description, moderation from public.projects where id = '00000000-0000-4000-c000-000000000001'$$,
  $$values ('kadal-draft-omr', 'Kadal Draft, OMR', 'Apartments by the sea.', 'draft')$$,
  'the boxes are stored and the project is still a draft'
);
select is(
  (select price_per_sqft from public.project_price_trends where project_id = '00000000-0000-4000-c000-000000000001'),
  6200,
  'the price trend is stored'
);
select throws_ok(
  $$update public.projects set slug = 'kadal-live' where id = '00000000-0000-4000-c000-000000000001'$$,
  '23505', null, 'a page address another project has is still refused'
);

select * from finish();
rollback;
