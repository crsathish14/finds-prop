-- Projects in the homepage rows (3 Dec 2026) and the Star of the month section (8 Dec 2026, ADR-241). Tests: DB-FN-home-projects.
-- home_projects() gives visitors the Featured projects, the newest projects or all the Featured projects (the 'star' kind), only
-- approved and published ones of active builders and agents, newest first, narrowed to a city when one is given, never a phone
-- or an email, at most 6 (featured), 8 (newest) or 12 (star), and an error for an unknown kind. Fictional data only.
begin;
select plan(25);

insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-4000-8000-0000000000d1', 'hp-builder@example.test', now()),
  ('00000000-0000-4000-8000-0000000000d2', 'hp-agent@example.test', now()),
  ('00000000-0000-4000-8000-0000000000d3', 'hp-closed@example.test', now());
insert into public.user_roles (user_id, role) values
  ('00000000-0000-4000-8000-0000000000d1', 'builder'),
  ('00000000-0000-4000-8000-0000000000d2', 'builder'),
  ('00000000-0000-4000-8000-0000000000d3', 'builder');
insert into public.builders (id, user_id, email, name, phone, kind, active) values
  ('00000000-0000-4000-b000-0000000000d1', '00000000-0000-4000-8000-0000000000d1', 'hp-builder@example.test', 'Sunrise Builders', '+919100000031', 'builder', true),
  ('00000000-0000-4000-b000-0000000000d2', '00000000-0000-4000-8000-0000000000d2', 'hp-agent@example.test', 'Meena Realty', '+919100000032', 'agent', true),
  ('00000000-0000-4000-b000-0000000000d3', '00000000-0000-4000-8000-0000000000d3', 'hp-closed@example.test', 'Closed Builders', '+919100000033', 'builder', false);

-- Live projects: one Featured (a day old), one plain (new, in Madurai, by an agent). Not live: one under review, one not
-- published, one of a builder who is switched off.
insert into public.projects (id, slug, name, builder_id, locality, city, moderation, published, moderated_at, featured, created_at) values
  ('00000000-0000-4000-c000-0000000000d1', 'hp-featured', 'Featured Tower', '00000000-0000-4000-b000-0000000000d1', 'Adyar', 'Chennai', 'approved', true, now(), true, now() - interval '1 day'),
  ('00000000-0000-4000-c000-0000000000d2', 'hp-plain', 'Plain Court', '00000000-0000-4000-b000-0000000000d2', 'Anna Nagar', 'Madurai', 'approved', true, now(), false, now()),
  ('00000000-0000-4000-c000-0000000000d3', 'hp-review', 'Review Heights', '00000000-0000-4000-b000-0000000000d1', 'Guindy', 'Chennai', 'pending', false, null, true, now()),
  ('00000000-0000-4000-c000-0000000000d4', 'hp-hidden', 'Hidden Villas', '00000000-0000-4000-b000-0000000000d1', 'Velachery', 'Chennai', 'approved', false, now(), true, now()),
  ('00000000-0000-4000-c000-0000000000d5', 'hp-closed', 'Closed Square', '00000000-0000-4000-b000-0000000000d3', 'Adyar', 'Chennai', 'approved', true, now(), true, now());

set local role anon;

select is(
  (select jsonb_array_length(public.home_projects('newest'))),
  2,
  'DB-FN-home-projects: the newest row holds only approved, published projects of active builders and agents'
);
select is(
  (select public.home_projects('newest') -> 0 ->> 'slug'),
  'hp-plain',
  'the newest project comes first'
);
select is(
  (select jsonb_array_length(public.home_projects('featured'))),
  1,
  'the featured row holds only the live project that carries the Featured flag'
);
select is(
  (select public.home_projects('featured') -> 0 ->> 'slug'),
  'hp-featured',
  'the Featured project is the one that is live and flagged'
);
select is(
  (select public.home_projects('newest', 'Madurai') -> 0 ->> 'slug'),
  'hp-plain',
  'a city narrows the row to its own projects'
);
select is(
  (select jsonb_array_length(public.home_projects('featured', 'Madurai'))),
  0,
  'a city with no Featured project gives an empty row'
);
select is(
  (select public.home_projects('newest') -> 0 -> 'builders' ->> 'name'),
  'Meena Realty',
  'an agent''s project is in the row, with the agent''s name'
);
select ok(
  not (public.home_projects('newest') -> 0) ? 'phone'
    and not (public.home_projects('newest') -> 0) ? 'email'
    and not (public.home_projects('newest') -> 0 -> 'builders') ? 'phone'
    and not (public.home_projects('newest') -> 0 -> 'builders') ? 'email'
    and not (public.home_projects('newest') -> 0) ? 'builder_id',
  'no phone, no email and no account in what a visitor reads'
);
select throws_ok(
  $$select public.home_projects('oldest')$$,
  '22023', null, 'an unknown kind is an error'
);

-- The star kind: every live Featured project, with the same city rule.
select is(
  (select jsonb_array_length(public.home_projects('star'))),
  1,
  'the star row holds the live Featured project'
);
select is(
  (select public.home_projects('star') -> 0 ->> 'slug'),
  'hp-featured',
  'the star row gives the same project as the featured row'
);
select ok(
  not exists (
    select 1 from jsonb_array_elements(public.home_projects('star')) as item
    where item ->> 'slug' in ('hp-plain', 'hp-review', 'hp-hidden', 'hp-closed')
  ),
  'the star row leaves out a plain, an unapproved, an unpublished and an inactive builder''s project'
);
select is(
  (select jsonb_array_length(public.home_projects('star', 'Madurai'))),
  0,
  'a city with no Featured project gives an empty star row'
);
select is(
  (select public.home_projects('star', 'Chennai') -> 0 ->> 'slug'),
  'hp-featured',
  'a city narrows the star row to its own Featured projects'
);

-- The sizes of the rows: at most 6 Featured and 8 newest.
reset role;
insert into public.projects (id, slug, name, builder_id, locality, city, moderation, published, moderated_at, featured, created_at)
select ('00000000-0000-4000-c000-00000000e' || lpad(n::text, 3, '0'))::uuid, 'hp-more-' || n::text, 'More Project ' || n::text,
  '00000000-0000-4000-b000-0000000000d1', 'Adyar', 'Chennai', 'approved', true, now(), true, now() - (n || ' hours')::interval
from generate_series(1, 10) as n;
set local role anon;
select is(
  (select jsonb_array_length(public.home_projects('newest'))),
  8,
  'the newest row holds at most 8 projects'
);
select is(
  (select jsonb_array_length(public.home_projects('featured'))),
  6,
  'the featured row holds at most 6 projects'
);
select is(
  (select public.home_projects('newest') -> 0 ->> 'slug'),
  'hp-plain',
  'the newest project is still first among the many'
);

-- Star: all 11 live Featured projects fit under the cap of 12, newest first.
select is(
  (select jsonb_array_length(public.home_projects('star'))),
  11,
  'the star row holds all the Featured projects while they are 12 or fewer'
);
select is(
  (select public.home_projects('star') -> 0 ->> 'slug'),
  'hp-more-1',
  'the star row starts with the newest Featured project'
);
select is(
  (select public.home_projects('star') -> 10 ->> 'slug'),
  'hp-featured',
  'the star row ends with the oldest Featured project'
);

-- Two more Featured projects in Chennai make 13, and an older one in Madurai makes 14: the star row stops at 12.
reset role;
insert into public.projects (id, slug, name, builder_id, locality, city, moderation, published, moderated_at, featured, created_at)
select ('00000000-0000-4000-c000-00000000e' || lpad(n::text, 3, '0'))::uuid, 'hp-more-' || n::text, 'More Project ' || n::text,
  '00000000-0000-4000-b000-0000000000d1', 'Adyar', 'Chennai', 'approved', true, now(), true, now() - (n || ' hours')::interval
from generate_series(11, 12) as n;
insert into public.projects (id, slug, name, builder_id, locality, city, moderation, published, moderated_at, featured, created_at) values
  ('00000000-0000-4000-c000-0000000000f1', 'hp-star-madurai', 'Star Madurai', '00000000-0000-4000-b000-0000000000d2', 'Anna Nagar', 'Madurai', 'approved', true, now(), true, now() - interval '30 hours');
set local role anon;
select is(
  (select jsonb_array_length(public.home_projects('star'))),
  12,
  'the star row holds at most 12 projects'
);
select is(
  (select array_agg(item ->> 'slug' order by ordinal) from jsonb_array_elements(public.home_projects('star')) with ordinality as listing(item, ordinal)),
  (select array_agg('hp-more-' || n::text order by n) from generate_series(1, 12) as n),
  'the star row keeps the 12 newest Featured projects, newest first'
);
select ok(
  not exists (
    select 1 from jsonb_array_elements(public.home_projects('star')) as item
    where item ->> 'slug' in ('hp-featured', 'hp-star-madurai')
  ),
  'the oldest Featured projects are the ones the star row drops'
);
select is(
  (select public.home_projects('star', 'Madurai') -> 0 ->> 'slug'),
  'hp-star-madurai',
  'the city is applied before the cap, so a city whose Featured project is old still shows it'
);
select is(
  (select jsonb_array_length(public.home_projects('featured'))),
  6,
  'the featured row still stops at 6 projects'
);

select * from finish();
rollback;
