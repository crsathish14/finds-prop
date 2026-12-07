-- G + N wins over the floors a project's flats name (owner's decision of 6 Dec 2026, ADR-233 amendment).
-- Tests: DB-TRG-project-unit-floor (a unit above G + N refused, equal allowed, blank G + N limits nothing, an
-- unchanged floor is not checked again), DB-TRG-project-floor-count (lowering or first giving G + N below a unit
-- refused, raising allowed), and existing rows left as they are. Fictional data only.
begin;
select plan(32);

-- ad is the reserved admin; b1 a builder.
insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-4000-8000-0000000000ad', 'support@drizzlemarketings.com', now()),
  ('00000000-0000-4000-8000-0000000000b1', 'sales@capfloors.example', now());
insert into public.user_roles (user_id, role) values ('00000000-0000-4000-8000-0000000000b1', 'builder');
insert into public.builders (id, user_id, email, name, active) values
  ('00000000-0000-4000-b000-000000000001', '00000000-0000-4000-8000-0000000000b1', 'sales@capfloors.example', 'Cap Floors', true);

-- 1 an apartment G + 3; 2 an apartment without G + N; 3 an apartment G + 8; 4 an apartment G + 3 whose units were
-- loaded above it before the rule (as dev's mock data is).
insert into public.projects (
  id, slug, name, builder_id, locality, city, project_type, property_type, project_status, price, price_type,
  rera_not_applicable_reason, tower_count, floor_count
) values
  ('00000000-0000-4000-c000-000000000001', 'cap-one', 'Cap One', '00000000-0000-4000-b000-000000000001', 'Adyar', 'Chennai', 'residential', 'apartment', 'ready_to_move', 5000000, 'basic', 'Below the size that needs registration.', 1, 3),
  ('00000000-0000-4000-c000-000000000002', 'cap-blank', 'Cap Blank', '00000000-0000-4000-b000-000000000001', 'Adyar', 'Chennai', 'residential', 'apartment', 'ready_to_move', 5000000, 'basic', 'Below the size that needs registration.', null, null),
  ('00000000-0000-4000-c000-000000000003', 'cap-eight', 'Cap Eight', '00000000-0000-4000-b000-000000000001', 'Adyar', 'Chennai', 'residential', 'apartment', 'ready_to_move', 5000000, 'basic', 'Below the size that needs registration.', 1, 8),
  ('00000000-0000-4000-c000-000000000004', 'cap-old', 'Cap Old', '00000000-0000-4000-b000-000000000001', 'Adyar', 'Chennai', 'residential', 'apartment', 'ready_to_move', 5000000, 'basic', 'Below the size that needs registration.', 1, 3);

-- Loaded by the database's own user, as migrations, seed and mock data are: not checked.
insert into public.project_units (id, project_id, unit_number, floor_number, status) values
  ('00000000-0000-4000-d000-000000000031', '00000000-0000-4000-c000-000000000003', 'E-501', 5, 'available'),
  ('00000000-0000-4000-d000-000000000041', '00000000-0000-4000-c000-000000000004', 'O-901', 9, 'available'),
  ('00000000-0000-4000-d000-000000000042', '00000000-0000-4000-c000-000000000004', 'O-201', 2, 'available'),
  ('00000000-0000-4000-d000-000000000021', '00000000-0000-4000-c000-000000000002', 'B-2001', 20, 'available');

-- The DETAIL of the error a statement raises, or null when it runs.
create function pg_temp.detail_of(statement text) returns text
language plpgsql
as $$
declare
  found text;
begin
  execute statement;
  return null;
exception when others then
  get stacked diagnostics found = pg_exception_detail;
  return found;
end;
$$;

select has_trigger('public', 'project_units', 'project_units_floor_within_top', 'the unit floor trigger exists');
select has_trigger('public', 'projects', 'projects_floor_count_over_units', 'the G + N trigger exists');
select is(
  (select count(*)::integer from public.project_units where id = '00000000-0000-4000-d000-000000000041' and floor_number = 9),
  1,
  'existing rows are left as they are: a unit above its G + N stays'
);

-- The builder's units
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000b1", "role": "authenticated"}', true);

select lives_ok(
  $$insert into public.project_units (project_id, unit_number, floor_number) values ('00000000-0000-4000-c000-000000000001', 'A-301', 3)$$,
  'DB-TRG-project-unit-floor: a unit on the top floor of G + 3 is allowed'
);
select throws_ok(
  $$insert into public.project_units (project_id, unit_number, floor_number) values ('00000000-0000-4000-c000-000000000001', 'A-401', 4)$$,
  '23514', 'project_units.floor_above_top',
  'a unit above G + 3 is refused'
);
select is(
  pg_temp.detail_of($$insert into public.project_units (project_id, unit_number, floor_number) values ('00000000-0000-4000-c000-000000000001', 'A-901', 9)$$),
  '3',
  'the refusal says the project''s G + N'
);
select lives_ok(
  $$insert into public.project_units (project_id, unit_number, floor_number) values ('00000000-0000-4000-c000-000000000001', 'A-G01', 0)$$,
  'a ground-floor unit is allowed'
);
select lives_ok(
  $$insert into public.project_units (project_id, unit_number, floor_number) values ('00000000-0000-4000-c000-000000000001', 'A-B01', -1)$$,
  'a basement unit is allowed'
);
select lives_ok(
  $$insert into public.project_units (project_id, unit_number) values ('00000000-0000-4000-c000-000000000001', 'A-X01')$$,
  'a unit without a floor is allowed'
);
select lives_ok(
  $$insert into public.project_units (project_id, unit_number, floor_number) values ('00000000-0000-4000-c000-000000000002', 'B-5001', 50)$$,
  'a blank G + N limits nothing'
);
select throws_ok(
  $$update public.project_units set floor_number = 4 where unit_number = 'A-301'$$,
  '23514', 'project_units.floor_above_top',
  'moving a unit above G + N is refused'
);
select lives_ok(
  $$update public.project_units set status = 'sold' where id = '00000000-0000-4000-d000-000000000041'$$,
  'a unit already above G + N can still be marked sold'
);
select lives_ok(
  $$update public.project_units set floor_number = 9, price = 6000000 where id = '00000000-0000-4000-d000-000000000041'$$,
  'a save that sends the same floor is not checked again'
);
select throws_ok(
  $$update public.project_units set floor_number = 8 where id = '00000000-0000-4000-d000-000000000041'$$,
  '23514', 'project_units.floor_above_top',
  'a changed floor still above G + N is refused'
);
select lives_ok(
  $$update public.project_units set floor_number = 3 where id = '00000000-0000-4000-d000-000000000041'$$,
  'moving it down within G + N is allowed'
);

-- The builder's G + N
select throws_ok(
  $$update public.projects set floor_count = 4 where id = '00000000-0000-4000-c000-000000000003'$$,
  '23514', 'projects.floor_count_below_units',
  'DB-TRG-project-floor-count: lowering G + 8 to G + 4 below a unit on floor 5 is refused'
);
select is(
  pg_temp.detail_of($$update public.projects set floor_count = 2 where id = '00000000-0000-4000-c000-000000000003'$$),
  '5',
  'the refusal says the highest floor a unit names'
);
select lives_ok(
  $$update public.projects set floor_count = 5 where id = '00000000-0000-4000-c000-000000000003'$$,
  'lowering to the highest unit''s floor is allowed'
);
select lives_ok(
  $$update public.projects set floor_count = 10 where id = '00000000-0000-4000-c000-000000000003'$$,
  'raising G + N is allowed'
);
select throws_ok(
  $$update public.projects set floor_count = 10 where id = '00000000-0000-4000-c000-000000000002'$$,
  '23514', 'projects.floor_count_below_units',
  'giving G + N for the first time below a unit (floor 50) is refused'
);
select lives_ok(
  $$update public.projects set floor_count = 50 where id = '00000000-0000-4000-c000-000000000002'$$,
  'giving it at the highest unit''s floor is allowed'
);
select lives_ok(
  $$update public.projects set floor_count = null where id = '00000000-0000-4000-c000-000000000003'$$,
  'clearing G + N is allowed'
);

-- Project 4 again: a unit is still on floor 9 (O-901 moved to 3 above; put one back as the database's user).
reset role;
insert into public.project_units (project_id, unit_number, floor_number) values
  ('00000000-0000-4000-c000-000000000004', 'O-902', 9);
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000b1", "role": "authenticated"}', true);

select lives_ok(
  $$update public.projects set name = 'Cap Old Towers', floor_count = 3 where id = '00000000-0000-4000-c000-000000000004'$$,
  'a save that keeps G + N as it was is not checked, even with a unit above it'
);
select lives_ok(
  $$update public.projects set floor_count = 4 where id = '00000000-0000-4000-c000-000000000004'$$,
  'raising G + N while a unit is still above it is allowed'
);
select throws_ok(
  $$update public.projects set floor_count = 3 where id = '00000000-0000-4000-c000-000000000004'$$,
  '23514', 'projects.floor_count_below_units',
  'lowering it again is refused'
);

-- The admin
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000ad", "role": "authenticated"}', true);
select ok((select public.is_super_admin()), 'the reserved admin is the super admin');
select throws_ok(
  $$insert into public.project_units (project_id, unit_number, floor_number) values ('00000000-0000-4000-c000-000000000001', 'A-402', 4)$$,
  '23514', 'project_units.floor_above_top',
  'the admin''s unit above G + N is refused too'
);
select lives_ok(
  $$insert into public.project_units (project_id, unit_number, floor_number) values ('00000000-0000-4000-c000-000000000001', 'A-302', 3)$$,
  'the admin''s unit on the top floor is allowed'
);
select throws_ok(
  $$update public.projects set floor_count = 2 where id = '00000000-0000-4000-c000-000000000001'$$,
  '23514', 'projects.floor_count_below_units',
  'the admin cannot lower G + N below a unit either'
);

-- The database's own user
reset role;
select lives_ok(
  $$insert into public.project_units (project_id, unit_number, floor_number) values ('00000000-0000-4000-c000-000000000001', 'A-1201', 12)$$,
  'the database''s own user (migrations, seed, mock data) is not checked'
);
select lives_ok(
  $$update public.projects set floor_count = 1 where id = '00000000-0000-4000-c000-000000000001'$$,
  'nor is its change of G + N'
);
select is(
  (select max(floor_number)::integer from public.project_units where project_id = '00000000-0000-4000-c000-000000000001'),
  12,
  'what it wrote is kept'
);

select * from finish();
rollback;
