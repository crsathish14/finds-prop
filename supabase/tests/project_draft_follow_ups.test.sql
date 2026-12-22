-- F04 follow-up: the files of deleted projects and the counts that leave drafts out (ADR-254).
-- Tests: DB-FN-orphan_project_files, DB-FN-builder_insights-drafts, DB-FN-admin_builder_overview-drafts,
-- DB-PRIV-project-files.
begin;
select plan(8);

insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-4000-8000-0000000000ad', 'support@drizzlemarketings.com', now()),
  ('00000000-0000-4000-8000-0000000000b1', 'sales@kadalhomes.example', now());
insert into public.user_roles (user_id, role) values
  ('00000000-0000-4000-8000-0000000000b1', 'builder');
insert into public.builders (id, user_id, email, name) values
  ('00000000-0000-4000-b000-000000000001', '00000000-0000-4000-8000-0000000000b1', 'sales@kadalhomes.example', 'Kadal Homes');

-- One project waiting and one draft. `...c009` is a project that does not exist (any more).
insert into public.projects (id, slug, name, builder_id, locality, moderation, published) values
  ('00000000-0000-4000-c000-000000000001', 'kadal-vista', 'Kadal Vista', '00000000-0000-4000-b000-000000000001', 'Adyar', 'pending', false),
  ('00000000-0000-4000-c000-000000000002', 'kadal-sky', 'Kadal Sky', '00000000-0000-4000-b000-000000000001', 'Adyar', 'draft', false);
-- A file of the missing folder that a project still names is kept.
update public.projects set images = array['00000000-0000-4000-c000-000000000009/used.webp']
where id = '00000000-0000-4000-c000-000000000001';

insert into storage.objects (bucket_id, name, created_at) values
  ('project-media', '00000000-0000-4000-c000-000000000001/kept.webp', now() - interval '2 days'),
  ('project-media', '00000000-0000-4000-c000-000000000002/draft.webp', now() - interval '2 days'),
  ('project-media', '00000000-0000-4000-c000-000000000009/gone.webp', now() - interval '2 days'),
  ('project-media', '00000000-0000-4000-c000-000000000009/used.webp', now() - interval '2 days'),
  ('project-media', '00000000-0000-4000-c000-000000000009/fresh.webp', now() - interval '1 minute'),
  ('project-media', 'seed/picture.webp', now() - interval '2 days'),
  ('site-assets', '00000000-0000-4000-c000-000000000009/other.webp', now() - interval '2 days');

select is(
  (select array_agg(name order by name) from public.orphan_project_files()),
  array['00000000-0000-4000-c000-000000000009/gone.webp'],
  'only an old file of a project that no longer exists, named by nothing, is listed'
);
select is(
  (select count(*) from public.orphan_project_files(0))::int,
  2,
  'with no age limit the fresh file is listed too'
);
select is(
  (select count(*) from public.orphan_project_files(0, 1))::int,
  1,
  'the limit is kept'
);
select ok(
  not has_function_privilege('anon', 'public.orphan_project_files(integer,integer)', 'execute')
    and not has_function_privilege('authenticated', 'public.orphan_project_files(integer,integer)', 'execute')
    and has_function_privilege('service_role', 'public.orphan_project_files(integer,integer)', 'execute'),
  'only the server may list the files'
);

-- The draft is deleted: its file is now listed.
delete from public.projects where id = '00000000-0000-4000-c000-000000000002';
select ok(
  exists (
    select 1 from public.orphan_project_files()
    where name = '00000000-0000-4000-c000-000000000002/draft.webp'
  ),
  'the file of a deleted draft is listed'
);

insert into public.projects (id, slug, name, builder_id, locality, moderation, published) values
  ('00000000-0000-4000-c000-000000000003', 'kadal-bay', 'Kadal Bay', '00000000-0000-4000-b000-000000000001', 'Adyar', 'draft', false);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000b1","role":"authenticated"}', true);
select is(
  (select projects from public.builder_insights('2026-10-01', '2026-10-31'))::int,
  1,
  'a draft is not one of the builder''s projects in Insights'
);
select is(
  (select projects from public.builder_insights('2026-10-01', '2026-10-31', '00000000-0000-4000-c000-000000000003'))::int,
  0,
  'asking for a draft counts no project'
);
reset role;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000ad","role":"authenticated"}', true);
select is(
  (select projects from public.admin_builder_overview()
   where id = '00000000-0000-4000-b000-000000000001')::int,
  1,
  'the admin''s builder table does not count drafts'
);
reset role;

select * from finish();
rollback;
