-- Explore in 3D readers (ADR-233 parts 2 and 3). Tests: DB-FN-explore-city, DB-FN-explore-builder, DB-FN-explore-floors,
-- DB-FN-explore-amenities.
-- explore_city() lists the live projects of one city that have a map point, for signed-in people only (login wall,
-- ADR-171); explore_builder() gives one active builder's live projects to anyone; explore_floors() gives per floor
-- counts of available, on hold and sold flats with their BHK, sizes and facings, never a price. Each repeats the
-- public row rule (approved, published, active builder). Fictional data only.
begin;
select plan(26);

insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-4000-8000-0000000000e1', 'explore1@example.test', now()),
  ('00000000-0000-4000-8000-0000000000e2', 'explore2@example.test', now()),
  ('00000000-0000-4000-8000-0000000000e3', 'explore3@example.test', now());
insert into public.user_roles (user_id, role) values
  ('00000000-0000-4000-8000-0000000000e1', 'builder'),
  ('00000000-0000-4000-8000-0000000000e2', 'builder');
insert into public.builders (id, user_id, email, name, active) values
  ('00000000-0000-4000-b000-0000000000e1', '00000000-0000-4000-8000-0000000000e1', 'explore1@example.test', 'Tide Builders', true),
  ('00000000-0000-4000-b000-0000000000e2', '00000000-0000-4000-8000-0000000000e2', 'explore2@example.test', 'Closed Builders', false);

-- Tide has: a live Chennai apartment with a pin (e1), a live Chennai villa without a pin (e2), a live Madurai plot
-- (e3), a project under review (e4) and an unpublished one (e5). The switched-off builder has a live project (e6).
insert into public.projects (
  id, slug, name, builder_id, locality, city, moderation, published, moderated_at, latitude, longitude,
  property_type, total_units, featured
) values
  ('00000000-0000-4000-c000-0000000000e1', 'tide-one', 'Tide One', '00000000-0000-4000-b000-0000000000e1', 'Adyar', 'Chennai', 'approved', true, now(), 13.0, 80.25, 'apartment', 96, true),
  ('00000000-0000-4000-c000-0000000000e2', 'tide-two', 'Tide Two', '00000000-0000-4000-b000-0000000000e1', 'Velachery', 'Chennai', 'approved', true, now(), null, null, 'villa', 12, false),
  ('00000000-0000-4000-c000-0000000000e3', 'tide-three', 'Tide Three', '00000000-0000-4000-b000-0000000000e1', 'Anna Nagar', 'Madurai', 'approved', true, now(), 9.93, 78.12, 'plot', 40, false),
  ('00000000-0000-4000-c000-0000000000e6', 'closed-one', 'Closed One', '00000000-0000-4000-b000-0000000000e2', 'Adyar', 'Chennai', 'approved', true, now(), 13.01, 80.25, 'apartment', 40, false);
insert into public.projects (id, slug, name, builder_id, locality, city, moderation, published, latitude, longitude) values
  ('00000000-0000-4000-c000-0000000000e4', 'tide-four', 'Tide Four', '00000000-0000-4000-b000-0000000000e1', 'Adyar', 'Chennai', 'pending', false, 13.02, 80.25),
  ('00000000-0000-4000-c000-0000000000e5', 'tide-five', 'Tide Five', '00000000-0000-4000-b000-0000000000e1', 'Adyar', 'Chennai', 'approved', false, 13.03, 80.25);
update public.projects set tower_count = 2, floor_count = 12 where id = '00000000-0000-4000-c000-0000000000e1';
update public.projects set amenities = '{Swimming Pool,Gym,Security}' where id = '00000000-0000-4000-c000-0000000000e1';

-- Units of Tide One: floor 1 has two available 2 BHK and one sold 3 BHK; floor 2 one on hold; one unit has no floor.
insert into public.project_units (project_id, unit_number, floor_number, bhk, area_sqft, facing, price, status) values
  ('00000000-0000-4000-c000-0000000000e1', 'A-101', 1, 2, 1050, 'East', 7500000, 'available'),
  ('00000000-0000-4000-c000-0000000000e1', 'A-102', 1, 2, 1100, 'North', 7600000, 'available'),
  ('00000000-0000-4000-c000-0000000000e1', 'A-103', 1, 3, 1480, 'East', 9900000, 'sold'),
  ('00000000-0000-4000-c000-0000000000e1', 'A-201', 2, 3, 1480, null, 9900000, 'hold'),
  ('00000000-0000-4000-c000-0000000000e1', 'A-000', null, 2, 1000, 'West', 7000000, 'available'),
  ('00000000-0000-4000-c000-0000000000e6', 'C-101', 1, 2, 1000, 'East', 7000000, 'available');

-- The builder is sponsored (the admin's picks, ADR-191).
insert into public.site_settings (key, value)
values ('sponsored_builders', '{"featured": ["00000000-0000-4000-b000-0000000000e1"], "spotlight": []}'::jsonb)
on conflict (key) do update set value = excluded.value;

-- Grants
select ok(
  not has_function_privilege('anon', 'public.explore_city(text)', 'execute'),
  'DB-FN-explore-city: a visitor cannot list a whole city (login wall, ADR-171)'
);
select ok(
  has_function_privilege('authenticated', 'public.explore_city(text)', 'execute'),
  'a signed-in person can list a city'
);
select ok(
  has_function_privilege('anon', 'public.explore_builder(uuid)', 'execute')
  and has_function_privilege('anon', 'public.explore_floors(uuid)', 'execute'),
  'DB-FN-explore-builder and DB-FN-explore-floors: open to visitors, like the builder and project pages'
);
select ok(
  not has_function_privilege('anon', 'public.explore_projects(text, uuid)', 'execute')
  and not has_function_privilege('authenticated', 'public.explore_projects(text, uuid)', 'execute'),
  'the shared reader is for the database itself'
);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000e3", "role": "authenticated"}', true);

-- explore_city()
select is(
  (select jsonb_array_length(public.explore_city('Chennai'))),
  1,
  'a city lists only the live projects with a map point of active builders'
);
select is(
  (select public.explore_city(' chennai ') -> 0 ->> 'slug'),
  'tide-one',
  'the city is matched by its key, whatever the spaces and capitals'
);
select is(
  (select (public.explore_city('Chennai') -> 0 ->> 'tower_count')::integer),
  2,
  'the towers the builder gave are included'
);
select is(
  (select (public.explore_city('Chennai') -> 0 ->> 'floor_count')::integer),
  12,
  'the floors the builder gave are included'
);
select is(
  (select public.explore_city('Chennai') -> 0 ->> 'builder_name'),
  'Tide Builders',
  'the builder''s name comes with each project'
);
select is(
  (select (public.explore_city('Chennai') -> 0 ->> 'sponsored')::boolean),
  true,
  'a builder the admin picked as sponsored is marked'
);
select is(
  (select (public.explore_city('Chennai') -> 0 ->> 'featured')::boolean),
  true,
  'the Featured flag is included'
);
select is(
  (select public.explore_city('Chennai') -> 0 -> 'amenities'),
  '["Swimming Pool", "Gym", "Security"]'::jsonb,
  'DB-FN-explore-amenities: the project''s own amenities list comes with each city row, as typed and in order'
);
select is(
  (select jsonb_array_length(public.explore_city('Madurai'))),
  1,
  'another city lists its own projects'
);
select is(
  (select public.explore_city('Nowhere')),
  '[]'::jsonb,
  'a city with no projects gives an empty list'
);
select ok(
  (select not (public.explore_city('Chennai') -> 0 ? 'contact_phone')
     and not (public.explore_city('Chennai') -> 0 ? 'price')),
  'no phone and no price in a city row'
);

reset role;
set local role anon;

-- explore_builder()
select is(
  (select jsonb_array_length(public.explore_builder('00000000-0000-4000-b000-0000000000e1'))),
  3,
  'a builder''s world has their live projects, with or without a pin, in every city'
);
select is(
  (select jsonb_array_length(public.explore_builder('00000000-0000-4000-b000-0000000000e2'))),
  0,
  'a switched-off builder has no world'
);
select is(
  (select public.explore_builder('00000000-0000-4000-b000-0000000000ff')),
  '[]'::jsonb,
  'an unknown builder gives an empty list'
);

select is(
  (select (public.explore_builder('00000000-0000-4000-b000-0000000000e1') -> 0) -> 'amenities'),
  '["Swimming Pool", "Gym", "Security"]'::jsonb,
  'a builder''s world gives the same amenities list'
);
select is(
  (select jsonb_agg(row_item -> 'amenities')
     from jsonb_array_elements(public.explore_builder('00000000-0000-4000-b000-0000000000e1')) as row_item
     where row_item ->> 'slug' = 'tide-two'),
  '[[]]'::jsonb,
  'a project with no amenities gives an empty list, never null'
);
select ok(
  not has_function_privilege('anon', 'public.explore_projects(text, uuid)', 'execute')
  and has_function_privilege('service_role', 'public.explore_projects(text, uuid)', 'execute'),
  'the shared reader keeps its grants after the amenities change'
);

-- explore_floors()
select is(
  (select jsonb_array_length(public.explore_floors('00000000-0000-4000-c000-0000000000e1'))),
  2,
  'one row per floor that has units with a floor number'
);
select is(
  (select (public.explore_floors('00000000-0000-4000-c000-0000000000e1') -> 0)
     - 'area_min_sqft' - 'area_max_sqft'),
  '{"floor": 1, "available": 2, "hold": 0, "sold": 1, "bhk": [2, 3], "facings": ["East", "North"]}'::jsonb,
  'floor 1: two available, one sold, its BHK and facings'
);
select ok(
  (select not (public.explore_floors('00000000-0000-4000-c000-0000000000e1') -> 0 ? 'price')
     and not (public.explore_floors('00000000-0000-4000-c000-0000000000e1') -> 0 ? 'unit_number')),
  'no price and no unit number in a floor row'
);
select is(
  (select public.explore_floors('00000000-0000-4000-c000-0000000000e6')),
  '[]'::jsonb,
  'a switched-off builder''s project gives no floors'
);
select is(
  (select public.explore_floors('00000000-0000-4000-c000-0000000000e4')),
  '[]'::jsonb,
  'a project under review gives no floors'
);

select * from finish();
rollback;
