-- Real buildings in 3D, the data (ADR-237 part 2). Tests: DB-FN-admin-set-project-elevation,
-- DB-FN-admin-undo-project-elevation, DB-FN-admin-project-elevation, DB-CON-project-elevation (kind, shape, size),
-- DB-PRIV-project-elevation (no column grant, builders refused), DB-TRG-project-elevation-kind,
-- DB-TRG-audit-project-elevation, DB-FN-explore-elevation (the readers carry it).
-- Only the super admin writes a project's building description, through two functions; saving needs the project's
-- G + N; the previous one is kept for undo; each change is recorded without the description itself. Fictional data
-- only.
begin;
select plan(51);

-- ad is the reserved admin; b1 a builder; c1 a customer.
insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-4000-8000-0000000000ad', 'support@drizzlemarketings.com', now()),
  ('00000000-0000-4000-8000-0000000000b1', 'sales@elevhomes.example', now());
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-4000-8000-0000000000c1', '919100000001', now());
insert into public.user_roles (user_id, role) values ('00000000-0000-4000-8000-0000000000b1', 'builder');
insert into public.builders (id, user_id, email, name, active) values
  ('00000000-0000-4000-b000-000000000001', '00000000-0000-4000-8000-0000000000b1', 'sales@elevhomes.example', 'Elev Homes', true);

-- 1 a live Chennai apartment, G + 3, one tower; 2 a live villa; 3 an apartment without G + N; 4 an apartment whose
-- builder will make it a villa; 5 a live office without a description.
insert into public.projects (
  id, slug, name, builder_id, locality, city, moderation, published, moderated_at, latitude, longitude,
  project_type, property_type, project_status, price, price_type, rera_not_applicable_reason, tower_count, floor_count
) values
  ('00000000-0000-4000-c000-000000000001', 'elev-one', 'Elev One', '00000000-0000-4000-b000-000000000001', 'Adyar', 'Chennai', 'approved', true, now(), 13.0, 80.25, 'residential', 'apartment', 'ready_to_move', 5000000, 'basic', 'Below the size that needs registration.', 1, 3),
  ('00000000-0000-4000-c000-000000000002', 'elev-villa', 'Elev Villa', '00000000-0000-4000-b000-000000000001', 'Adyar', 'Chennai', 'approved', true, now(), 13.01, 80.25, 'residential', 'villa', 'ready_to_move', 5000000, 'basic', 'Below the size that needs registration.', null, null),
  ('00000000-0000-4000-c000-000000000003', 'elev-no-floors', 'Elev No Floors', '00000000-0000-4000-b000-000000000001', 'Adyar', 'Chennai', 'approved', true, now(), 13.02, 80.25, 'residential', 'apartment', 'ready_to_move', 5000000, 'basic', 'Below the size that needs registration.', null, null),
  ('00000000-0000-4000-c000-000000000004', 'elev-switch', 'Elev Switch', '00000000-0000-4000-b000-000000000001', 'Adyar', 'Chennai', 'approved', true, now(), 13.03, 80.25, 'residential', 'apartment', 'ready_to_move', 5000000, 'basic', 'Below the size that needs registration.', 2, 5);
-- A commercial project gives its offer and its area.
insert into public.projects (
  id, slug, name, builder_id, locality, city, moderation, published, moderated_at, latitude, longitude,
  project_type, property_type, project_status, price, price_type, rera_not_applicable_reason, tower_count, floor_count,
  offer_type, area_min_sqft, area_max_sqft
) values
  ('00000000-0000-4000-c000-000000000005', 'elev-office', 'Elev Office', '00000000-0000-4000-b000-000000000001', 'Guindy', 'Chennai', 'approved', true, now(), 13.04, 80.25, 'commercial', 'office', 'ready_to_move', 5000000, 'basic', 'Below the size that needs registration.', 1, 8, 'sale', 1200, 2400);

-- The entries of one project, oldest first.
create function pg_temp.elevation_entries(project uuid)
returns table (n bigint, actor_role text, had boolean, has boolean, bytes integer, undo boolean)
language sql
as $$
  select row_number() over (order by id), actor_role, (diff ->> 'had')::boolean, (diff ->> 'has')::boolean,
    (diff ->> 'bytes')::integer, (diff ->> 'undo')::boolean
  from public.audit_log
  where action = 'project.elevation_changed' and entity_id = project::text
$$;

-- Shape and grants
select has_column('public', 'projects', 'elevation', 'projects.elevation exists');
select has_column('public', 'projects', 'elevation_previous', 'projects.elevation_previous exists');
select ok(
  not has_column_privilege('authenticated', 'public.projects', 'elevation', 'SELECT')
  and not has_column_privilege('authenticated', 'public.projects', 'elevation', 'INSERT')
  and not has_column_privilege('authenticated', 'public.projects', 'elevation', 'UPDATE')
  and not has_column_privilege('authenticated', 'public.projects', 'elevation_previous', 'SELECT')
  and not has_column_privilege('authenticated', 'public.projects', 'elevation_previous', 'INSERT')
  and not has_column_privilege('authenticated', 'public.projects', 'elevation_previous', 'UPDATE')
  and not has_column_privilege('anon', 'public.projects', 'elevation', 'SELECT'),
  'DB-PRIV-project-elevation: no signed-in person or visitor reads or writes the two columns directly'
);
select ok(
  not has_function_privilege('anon', 'public.admin_set_project_elevation(uuid, jsonb)', 'execute')
  and not has_function_privilege('anon', 'public.admin_undo_project_elevation(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.admin_project_elevation(uuid)', 'execute'),
  'a visitor cannot run the elevation functions'
);
select ok(
  has_function_privilege('authenticated', 'public.admin_set_project_elevation(uuid, jsonb)', 'execute')
  and has_function_privilege('authenticated', 'public.admin_undo_project_elevation(uuid)', 'execute')
  and has_function_privilege('authenticated', 'public.admin_project_elevation(uuid)', 'execute'),
  'signed-in people may call them; each checks for the admin itself'
);
select has_trigger('public', 'projects', 'projects_clear_elevation', 'the kind trigger exists');
select has_trigger('public', 'projects', 'projects_audit_elevation', 'the audit trigger exists');

-- The compact size, as JSON.stringify counts it
select is(public.json_compact_bytes('{"a": [1, 2], "b": "x", "c": {}}'::jsonb), 26, 'objects, arrays and strings counted without spaces');
select is(public.json_compact_bytes('{"name": "é"}'::jsonb), 13, 'a letter outside ASCII counts its UTF-8 bytes');
select is(public.json_compact_bytes('[]'::jsonb), 2, 'an empty list is two bytes');

-- The admin
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000ad", "role": "authenticated"}', true);

select is(
  public.admin_project_elevation('00000000-0000-4000-c000-000000000001'),
  jsonb_build_object(
    'id', '00000000-0000-4000-c000-000000000001', 'slug', 'elev-one', 'name', 'Elev One', 'property_type', 'apartment',
    'tower_count', 1, 'floor_count', 3, 'elevation', null, 'elevation_previous', null
  ),
  'DB-FN-admin-project-elevation: the admin reads the description, the previous one, the kind, towers and G + N'
);

select is(
  public.admin_set_project_elevation('00000000-0000-4000-c000-000000000001', '{"version": 1, "outline": {"shape": "rectangle", "width": 14, "depth": 18}}') -> 'elevation',
  '{"version": 1, "outline": {"shape": "rectangle", "width": 14, "depth": 18}}'::jsonb,
  'DB-FN-admin-set-project-elevation: the admin saves a description'
);

select is(
  public.admin_set_project_elevation('00000000-0000-4000-c000-000000000001', '{"version": 1, "outline": {"shape": "L", "width": 20, "depth": 20}}'),
  jsonb_build_object(
    'id', '00000000-0000-4000-c000-000000000001', 'slug', 'elev-one', 'name', 'Elev One', 'property_type', 'apartment',
    'tower_count', 1, 'floor_count', 3,
    'elevation', '{"version": 1, "outline": {"shape": "L", "width": 20, "depth": 20}}'::jsonb,
    'elevation_previous', '{"version": 1, "outline": {"shape": "rectangle", "width": 14, "depth": 18}}'::jsonb
  ),
  'saving again keeps the one before as the previous'
);
select is(
  public.admin_set_project_elevation('00000000-0000-4000-c000-000000000001', '{"version": 1, "outline": {"shape": "L", "width": 20, "depth": 20}}') -> 'elevation_previous',
  '{"version": 1, "outline": {"shape": "rectangle", "width": 14, "depth": 18}}'::jsonb,
  'saving the same description again changes nothing: the previous one is not lost'
);

select is(
  public.admin_undo_project_elevation('00000000-0000-4000-c000-000000000001') - 'id' - 'slug' - 'name' - 'property_type' - 'tower_count' - 'floor_count',
  jsonb_build_object(
    'elevation', '{"version": 1, "outline": {"shape": "rectangle", "width": 14, "depth": 18}}'::jsonb,
    'elevation_previous', '{"version": 1, "outline": {"shape": "L", "width": 20, "depth": 20}}'::jsonb
  ),
  'DB-FN-admin-undo-project-elevation: undo swaps the current and the previous'
);

select is(
  public.admin_set_project_elevation('00000000-0000-4000-c000-000000000001', null) - 'id' - 'slug' - 'name' - 'property_type' - 'tower_count' - 'floor_count',
  jsonb_build_object(
    'elevation', null,
    'elevation_previous', '{"version": 1, "outline": {"shape": "rectangle", "width": 14, "depth": 18}}'::jsonb
  ),
  'removing keeps the removed one as the previous'
);
select is(
  public.admin_undo_project_elevation('00000000-0000-4000-c000-000000000001') -> 'elevation',
  '{"version": 1, "outline": {"shape": "rectangle", "width": 14, "depth": 18}}'::jsonb,
  'undo after a remove brings it back'
);
select is(
  public.admin_set_project_elevation('00000000-0000-4000-c000-000000000005', null) -> 'elevation',
  'null'::jsonb,
  'removing when there is none changes nothing'
);
select is(
  public.admin_set_project_elevation('00000000-0000-4000-c000-000000000005', '{"version": 1, "outline": {"shape": "rectangle", "width": 30, "depth": 20}}') ->> 'property_type',
  'office',
  'DB-CON-project-elevation: an office may have one'
);

-- What the admin cannot save
select throws_ok(
  $$select public.admin_set_project_elevation('00000000-0000-4000-c000-000000000002', '{"version": 1}')$$,
  '55000', 'project.elevation_kind', 'DB-CON-project-elevation: a villa cannot have a description (D1)'
);
select throws_ok(
  $$select public.admin_set_project_elevation('00000000-0000-4000-c000-000000000003', '{"version": 1}')$$,
  '55000', 'project.elevation_floors', 'saving needs the project''s G + N (D2)'
);
select throws_ok(
  $$select public.admin_set_project_elevation('00000000-0000-4000-c000-000000000001', '[1, 2]')$$,
  '22023', 'project.elevation_invalid', 'a description is a JSON object'
);
select throws_ok(
  $$select public.admin_set_project_elevation('00000000-0000-4000-c000-000000000001', jsonb_build_object('a', repeat('x', 16377)))$$,
  '22023', 'project.elevation_invalid', 'a description of 16385 bytes is refused'
);
select lives_ok(
  $$select public.admin_set_project_elevation('00000000-0000-4000-c000-000000000004', jsonb_build_object('a', repeat('x', 16376)))$$,
  'a description of exactly 16384 bytes is saved (ELEVATION_LIMIT_BYTES)'
);
select throws_ok(
  $$select public.admin_undo_project_elevation('00000000-0000-4000-c000-000000000005')$$,
  '55000', 'project.elevation_no_previous', 'undo needs a previous one'
);
select throws_ok(
  $$select public.admin_set_project_elevation('00000000-0000-4000-c000-0000000000ff', '{"version": 1}')$$,
  'P0002', 'project.not_found', 'an unknown project is not found'
);
select throws_ok(
  $$select public.admin_project_elevation('00000000-0000-4000-c000-0000000000ff')$$,
  'P0002', 'project.not_found', 'the read of an unknown project is not found'
);
select throws_ok(
  $$update public.projects set elevation = '{"version": 1}' where id = '00000000-0000-4000-c000-000000000001'$$,
  '42501', null, 'even the admin writes only through the functions'
);
-- The admin's save does not send the project back to review.
select is(
  (select moderation from public.admin_projects() where id = '00000000-0000-4000-c000-000000000001'),
  'approved',
  'a saved description leaves the project approved and live'
);

-- A builder, on their own project
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000b1", "role": "authenticated"}', true);
select throws_ok(
  $$select public.admin_set_project_elevation('00000000-0000-4000-c000-000000000001', '{"version": 1}')$$,
  '42501', 'project.not_allowed', 'DB-PRIV-project-elevation: a builder cannot save a description, even on their own project'
);
select throws_ok(
  $$select public.admin_undo_project_elevation('00000000-0000-4000-c000-000000000001')$$,
  '42501', 'project.not_allowed', 'a builder cannot undo'
);
select throws_ok(
  $$select public.admin_project_elevation('00000000-0000-4000-c000-000000000001')$$,
  '42501', 'project.not_allowed', 'a builder cannot use the admin''s read'
);
select throws_ok(
  $$update public.projects set elevation = null where id = '00000000-0000-4000-c000-000000000001'$$,
  '42501', null, 'a builder cannot update the column on their own project'
);
select throws_ok(
  $$select elevation from public.projects where id = '00000000-0000-4000-c000-000000000001'$$,
  '42501', null, 'nor read it directly'
);
select lives_ok(
  $$update public.projects set description = 'Now with a terrace garden.' where id = '00000000-0000-4000-c000-000000000005'$$,
  'the builder''s ordinary edit still works'
);
select lives_ok(
  $$update public.projects set property_type = 'villa', villa_type = 'individual', tower_count = null, floor_count = null
    where id = '00000000-0000-4000-c000-000000000004'$$,
  'DB-TRG-project-elevation-kind: a builder can still turn an apartment with a description into a villa'
);

-- A customer
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000c1", "role": "authenticated"}', true);
select throws_ok(
  $$select public.admin_set_project_elevation('00000000-0000-4000-c000-000000000001', null)$$,
  '42501', 'project.not_allowed', 'a customer cannot remove a description'
);

-- The readers, for a signed-in person and a visitor
select is(
  (select row_item -> 'elevation'
     from jsonb_array_elements(public.explore_city('Chennai')) as row_item where row_item ->> 'slug' = 'elev-one'),
  '{"version": 1, "outline": {"shape": "rectangle", "width": 14, "depth": 18}}'::jsonb,
  'DB-FN-explore-elevation: a city row carries the project''s description'
);
select is(
  (select row_item -> 'elevation'
     from jsonb_array_elements(public.explore_city('Chennai')) as row_item where row_item ->> 'slug' = 'elev-no-floors'),
  'null'::jsonb,
  'a project without one carries null'
);
reset role;
set local role anon;
select is(
  (select row_item -> 'elevation'
     from jsonb_array_elements(public.explore_builder('00000000-0000-4000-b000-000000000001')) as row_item
     where row_item ->> 'slug' = 'elev-one'),
  '{"version": 1, "outline": {"shape": "rectangle", "width": 14, "depth": 18}}'::jsonb,
  'a builder''s world (open to visitors, and the project page''s turntable) carries it too'
);
select ok(
  (select bool_and(not (row_item ? 'price') and not (row_item ? 'contact_phone'))
     from jsonb_array_elements(public.explore_builder('00000000-0000-4000-b000-000000000001')) as row_item),
  'still no price and no phone in a row'
);
reset role;

-- The kind switch cleared both, and was recorded with the builder as the actor.
select results_eq(
  $$select elevation is null, elevation_previous is null from public.projects where id = '00000000-0000-4000-c000-000000000004'$$,
  $$values (true, true)$$,
  'DB-TRG-project-elevation-kind: a project that stops being an apartment, flat or office loses its descriptions'
);
select results_eq(
  $$select actor_role, had, has from pg_temp.elevation_entries('00000000-0000-4000-c000-000000000004') where n = 2$$,
  $$values ('builder'::text, true, false)$$,
  'and the clearing is recorded with the builder as the actor'
);
select is(
  (select elevation is not null from public.projects where id = '00000000-0000-4000-c000-000000000005'),
  true,
  'the builder''s ordinary edit left the description alone'
);

-- The audit entries (ADR-123): project 1 was saved, saved again, saved the same (nothing), undone, removed and undone.
select results_eq(
  $$select actor_role, had, has, bytes, undo from pg_temp.elevation_entries('00000000-0000-4000-c000-000000000001')$$,
  $$values ('super_admin'::text, false, true, 67, false), ('super_admin', true, true, 59, false),
    ('super_admin', true, true, 67, true), ('super_admin', true, false, 0, false), ('super_admin', false, true, 67, true)$$,
  'DB-TRG-audit-project-elevation: each save, undo and remove is recorded with the admin, before and after, the size and undo; saving the same one writes nothing'
);
select ok(
  (select bool_and(not (diff ? 'elevation') and diff::text not like '%rectangle%')
   from public.audit_log where action = 'project.elevation_changed'),
  'an entry never holds the description'
);
select is(
  (select count(*)::int from pg_temp.elevation_entries('00000000-0000-4000-c000-000000000005')),
  1,
  'removing when there is none writes no entry'
);

-- The table's own checks hold for anyone, the owner included.
select throws_ok(
  $$update public.projects set elevation = '{"version": 1}' where id = '00000000-0000-4000-c000-000000000002'$$,
  '23514', null, 'DB-CON-project-elevation: the table refuses a description on a villa'
);
select throws_ok(
  $$update public.projects set elevation = '"text"' where id = '00000000-0000-4000-c000-000000000003'$$,
  '23514', null, 'the table refuses a description that is not an object'
);
select throws_ok(
  $$update public.projects set elevation_previous = jsonb_build_object('a', repeat('x', 16377))
    where id = '00000000-0000-4000-c000-000000000003'$$,
  '23514', null, 'the table refuses a previous one over 16384 bytes'
);
select ok(
  not has_function_privilege('anon', 'public.explore_projects(text, uuid)', 'execute')
  and not has_function_privilege('authenticated', 'public.explore_projects(text, uuid)', 'execute')
  and has_function_privilege('service_role', 'public.explore_projects(text, uuid)', 'execute')
  and has_function_privilege('anon', 'public.explore_builder(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.explore_city(text)', 'execute'),
  'the readers keep their grants'
);

select * from finish();
rollback;
