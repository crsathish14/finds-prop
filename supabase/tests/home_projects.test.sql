-- Projects in the homepage rows (3 Dec 2026). Tests: DB-FN-home-projects.
-- home_projects() gives visitors the Featured projects or the newest projects, only approved and published ones of active
-- builders and agents, newest first, narrowed to a city when one is given, never a phone or an email, at most 6 or 8, and an
-- error for an unknown kind. Fictional data only.
begin;
select plan(12);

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

select * from finish();
rollback;
