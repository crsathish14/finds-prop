-- ADR-275: a project for sale is a new project or a resale; rent and resale are one market, new the other.
-- Tests: DB-CON-projects-sale-type, DB-TRG-projects-sale-type, DB-FN-live_project_list-market,
-- DB-FN-project-reads-sale-type. Fictional data only.
begin;
select plan(21);

-- ad is the reserved admin; b1 is a builder; b2 is an agent.
insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-4000-8000-0000000000ad', 'support@drizzlemarketings.com', now()),
  ('00000000-0000-4000-8000-0000000000b1', 'builder1@example.test', now()),
  ('00000000-0000-4000-8000-0000000000b2', 'agent1@example.test', now());
insert into public.user_roles (user_id, role) values
  ('00000000-0000-4000-8000-0000000000b1', 'builder'),
  ('00000000-0000-4000-8000-0000000000b2', 'builder');
insert into public.builders (id, user_id, email, name, kind) values
  ('00000000-0000-4000-b000-000000000001', '00000000-0000-4000-8000-0000000000b1', 'builder1@example.test', 'Kadal Homes', 'builder'),
  ('00000000-0000-4000-b000-000000000002', '00000000-0000-4000-8000-0000000000b2', 'agent1@example.test', 'Meena Properties', 'agent');

insert into public.projects (
  id, slug, name, builder_id, locality, project_type, property_type, project_status, offer_type, sale_type,
  price, price_type, moderation, published, moderated_at, created_at, possession_date
) values
  ('00000000-0000-4000-c000-000000000001', 'new-homes', 'New Homes', '00000000-0000-4000-b000-000000000001', 'Adyar',
    'residential', 'apartment', 'new_launch', null, 'new', 7500000, 'basic', 'approved', true, now(), now(), '2028-03-01'),
  -- As an app that does not know the column yet writes it.
  ('00000000-0000-4000-c000-000000000002', 'unmarked-homes', 'Unmarked Homes', '00000000-0000-4000-b000-000000000001', 'Guindy',
    'residential', 'apartment', 'ready_to_move', 'sale', null, 6500000, 'basic', 'approved', true, now(), now() - interval '1 day', null),
  ('00000000-0000-4000-c000-000000000003', 'rent-flats', 'Rent Flats', '00000000-0000-4000-b000-000000000002', 'Porur',
    'residential', 'apartment', 'ready_to_move', 'rent', 'resale', 28000, 'rent_per_month', 'approved', true, now(), now() - interval '2 days', null),
  ('00000000-0000-4000-c000-000000000004', 'resale-flats', 'Resale Flats', '00000000-0000-4000-b000-000000000001', 'Velachery',
    'residential', 'apartment', 'ready_to_move', 'sale', 'resale', 5500000, 'basic', 'approved', true, now(), now() - interval '3 days', null),
  ('00000000-0000-4000-c000-000000000005', 'turns-rent', 'Turns Rent', '00000000-0000-4000-b000-000000000001', 'Tambaram',
    'residential', 'apartment', 'ready_to_move', 'sale', 'resale', null, null, 'pending', false, null, now(), null);

-- DB-TRG-projects-sale-type
select is(
  (select sale_type from public.projects where slug = 'rent-flats'), null,
  'a rent project keeps no new or resale value'
);
update public.projects set offer_type = 'rent' where slug = 'turns-rent';
select is(
  (select sale_type from public.projects where slug = 'turns-rent'), null,
  'a resale that becomes a rent project loses the value'
);
select is(
  (select sale_type from public.projects where slug = 'unmarked-homes'), null,
  'an empty value on a sale project is left empty'
);

-- DB-CON-projects-sale-type
select throws_ok(
  $$update public.projects set sale_type = 'sold' where slug = 'new-homes'$$,
  '23514', null, 'the value is new or resale'
);
select throws_ok(
  $$update public.projects set sale_type = 'resale' where slug = 'new-homes'$$,
  '23514', 'new row for relation "projects" violates check constraint "projects_resale_not_new_launch"',
  'a new launch cannot be a resale'
);
select throws_ok(
  $$update public.projects set project_status = 'new_launch', possession_date = '2028-03-01'
    where slug = 'resale-flats'$$,
  '23514', 'new row for relation "projects" violates check constraint "projects_resale_not_new_launch"',
  'a resale cannot become a new launch'
);

set local role authenticated;

-- DB-FN-live_project_list-market
select is(
  (select jsonb_agg(entry ->> 'slug') from jsonb_array_elements(public.live_project_list()) as entry),
  '["new-homes","unmarked-homes","rent-flats","resale-flats"]'::jsonb,
  'without a market the list has every live project, as before'
);
select is(
  (select jsonb_agg(entry ->> 'slug') from jsonb_array_elements(public.live_project_list(p_market => 'new')) as entry),
  '["new-homes","unmarked-homes"]'::jsonb,
  'new has the projects marked new and the sale projects with no value'
);
select is(
  (select jsonb_agg(entry ->> 'slug')
   from jsonb_array_elements(public.live_project_list(p_market => 'resale_rent')) as entry),
  '["rent-flats","resale-flats"]'::jsonb,
  'resale and rent has the rent projects and the resales'
);
select is(
  (select jsonb_agg(entry ->> 'slug')
   from jsonb_array_elements(public.live_project_list(1, null, 'resale_rent')) as entry),
  '["rent-flats"]'::jsonb,
  'the market is narrowed before the limit, so newer new projects take none of its places'
);
select throws_ok(
  $$select public.live_project_list(p_market => 'sale')$$,
  '22023', 'projects.invalid_market', 'an unknown market is refused'
);

-- DB-FN-project-reads-sale-type
select is(
  (select entry ->> 'sale_type' from jsonb_array_elements(public.live_project_list()) as entry
   where entry ->> 'slug' = 'resale-flats'),
  'resale', 'the list gives the value'
);
select is(
  public.public_project('resale-flats') -> 'project' ->> 'sale_type', 'resale', 'the project page read gives it'
);
select is(
  (select entry ->> 'sale_type' from jsonb_array_elements(public.home_projects('newest')) as entry
   where entry ->> 'slug' = 'resale-flats'),
  'resale', 'the home page rows give it'
);
select is(
  (select entry ->> 'sale_type'
   from jsonb_array_elements(public.builder_listings('00000000-0000-4000-b000-000000000001') -> 'projects') as entry
   where entry ->> 'slug' = 'resale-flats'),
  'resale', 'a builder''s page gives it'
);
select ok(
  (select entry ? 'sale_type' and entry ->> 'sale_type' is null
   from jsonb_array_elements(public.agent_listings('00000000-0000-4000-b000-000000000002') -> 'projects') as entry
   where entry ->> 'slug' = 'rent-flats'),
  'an agent''s page gives it, empty for a rent project'
);

-- A builder writing a value to a rent project changes nothing; changing it on a sale project is an edit (BR-41).
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000b2", "role": "authenticated"}', true);
update public.projects set sale_type = 'resale' where slug = 'rent-flats';
reset role;
select is(
  (select moderation from public.projects where slug = 'rent-flats'), 'approved',
  'a value written to a rent project is no edit'
);
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000b1", "role": "authenticated"}', true);
update public.projects set sale_type = 'resale' where slug = 'unmarked-homes';
reset role;
select is(
  (select sale_type || '/' || moderation from public.projects where slug = 'unmarked-homes'), 'resale/pending',
  'a builder who marks an approved project a resale sends it back to review'
);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000ad", "role": "authenticated"}', true);
update public.projects set sale_type = 'new' where slug = 'resale-flats';
select results_eq(
  $$select offer_type, sale_type, moderation from public.admin_project_overview() where slug = 'resale-flats'$$,
  $$values ('sale', 'new', 'approved')$$,
  'the admin changes it without a new review, and the admin''s list gives both values'
);
select results_eq(
  $$select offer_type, sale_type from public.admin_project_overview() where slug = 'rent-flats'$$,
  $$values ('rent', null::text)$$,
  'the admin''s list shows a rent project with no new or resale value'
);

reset role;
set local role anon;
select throws_ok(
  $$select sale_type from public.projects$$,
  '42501', null, 'a visitor who is not signed in cannot read it (the login wall, ADR-171)'
);
reset role;

select * from finish();
rollback;
