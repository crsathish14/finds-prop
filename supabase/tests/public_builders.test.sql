-- The builder's own page (3 Dec 2026). Tests: DB-FN-public-builders, DB-FN-builder-listings, DB-FN-builder-contact.
-- public_builders() gives visitors only safe fields of one active builder (never the phone or the email), counts live homes and
-- projects, lists the commonest localities, and answers nothing for an agent or a builder who is switched off; builder_listings()
-- gives their newest approved homes and live projects; builder_contact() gives the phone only to a signed-in caller with a
-- verified phone. Fictional data only.
begin;
select plan(19);

insert into auth.users (id, email, email_confirmed_at, phone, phone_confirmed_at) values
  ('00000000-0000-4000-8000-0000000000f1', 'builder1@example.test', now(), '919100000021', now()),
  ('00000000-0000-4000-8000-0000000000f2', 'builder2@example.test', now(), null, null),
  ('00000000-0000-4000-8000-0000000000f3', 'agent3@example.test', now(), null, null),
  ('00000000-0000-4000-8000-0000000000f4', 'builder4@example.test', now(), null, null);
insert into public.user_roles (user_id, role) values
  ('00000000-0000-4000-8000-0000000000f1', 'builder'),
  ('00000000-0000-4000-8000-0000000000f2', 'builder'),
  ('00000000-0000-4000-8000-0000000000f3', 'builder'),
  ('00000000-0000-4000-8000-0000000000f4', 'builder');
insert into public.builders (
  id, user_id, email, name, phone, kind, established_year, projects_delivered, tagline, website, active
) values
  ('00000000-0000-4000-b000-0000000000f1', '00000000-0000-4000-8000-0000000000f1', 'builder1@example.test', 'Sunrise Builders', '+919100000021', 'builder', 2005, 12, 'Homes built to last', 'https://sunrise.example.test', true),
  ('00000000-0000-4000-b000-0000000000f2', '00000000-0000-4000-8000-0000000000f2', 'builder2@example.test', 'Quiet Builder', '+919100000022', 'builder', null, null, null, null, true),
  ('00000000-0000-4000-b000-0000000000f3', '00000000-0000-4000-8000-0000000000f3', 'agent3@example.test', 'Plain Agent', '+919100000023', 'agent', null, null, null, null, true),
  ('00000000-0000-4000-b000-0000000000f4', '00000000-0000-4000-8000-0000000000f4', 'builder4@example.test', 'Closed Builder', '+919100000024', 'builder', null, null, null, null, false);

-- Builder 1 owns two approved homes in Adyar and one draft; the switched-off builder owns one approved home.
insert into public.properties (
  id, short_id, owner_id, status, listing_type, property_type, bhk, title, description, price, area_sqft,
  locality, city, state, pincode, address, location, published_at
)
select ('00000000-0000-4000-9000-00000000f00' || n::text)::uuid, 'bbbbbbb' || (n + 1)::text,
  case when n = 4 then '00000000-0000-4000-8000-0000000000f4'::uuid else '00000000-0000-4000-8000-0000000000f1'::uuid end,
  case when n = 3 then 'draft' else 'approved' end, 'sale', 'apartment', 2, 'Builder home number ' || n,
  'A bright two bedroom flat.', 8500000, 950, 'Adyar', 'Chennai', 'Tamil Nadu', '600020', '12 Beach Road',
  extensions.st_setsrid(extensions.st_makepoint(80.2707, 13.0827), 4326)::extensions.geography, now()
from generate_series(1, 4) as n;

-- Builder 1 has two live projects (Adyar and Velachery) and one waiting for review.
insert into public.projects (id, slug, name, builder_id, locality, moderation, published, moderated_at) values
  ('00000000-0000-4000-c000-0000000000f1', 'sunrise-one', 'Sunrise One', '00000000-0000-4000-b000-0000000000f1', 'Adyar', 'approved', true, now()),
  ('00000000-0000-4000-c000-0000000000f2', 'sunrise-two', 'Sunrise Two', '00000000-0000-4000-b000-0000000000f1', 'Velachery', 'approved', true, now());
insert into public.projects (id, slug, name, builder_id, locality, moderation, published) values
  ('00000000-0000-4000-c000-0000000000f3', 'sunrise-three', 'Sunrise Three', '00000000-0000-4000-b000-0000000000f1', 'Guindy', 'pending', false);

set local role anon;

-- public_builders()
select is(
  (select jsonb_array_length(public.public_builders('00000000-0000-4000-b000-0000000000f1'))),
  1,
  'DB-FN-public-builders: a visitor reads one active builder'
);
select is(
  (select (public.public_builders('00000000-0000-4000-b000-0000000000f1') -> 0 ->> 'listing_count')::integer),
  4,
  'two approved homes and two live projects are counted; a draft and a project under review are not'
);
select is(
  (select public.public_builders('00000000-0000-4000-b000-0000000000f1') -> 0 -> 'localities' ->> 0),
  'Adyar',
  'the builder''s commonest locality is listed first'
);
select is(
  (select public.public_builders('00000000-0000-4000-b000-0000000000f1') -> 0 ->> 'established_year'),
  '2005',
  'the year started is public'
);
select is(
  (select public.public_builders('00000000-0000-4000-b000-0000000000f1') -> 0 ->> 'projects_delivered'),
  '12',
  'the number of projects delivered is public'
);
select is(
  (select public.public_builders('00000000-0000-4000-b000-0000000000f1') -> 0 ->> 'website'),
  'https://sunrise.example.test',
  'the website the builder gave is public'
);
select ok(
  not (public.public_builders('00000000-0000-4000-b000-0000000000f1') -> 0) ? 'phone'
    and not (public.public_builders('00000000-0000-4000-b000-0000000000f1') -> 0) ? 'email',
  'no phone and no email in what a visitor reads'
);
select is(
  (select jsonb_array_length(public.public_builders('00000000-0000-4000-b000-0000000000f2'))),
  1,
  'a builder with nothing live still has a page'
);
select is(
  (select jsonb_array_length(public.public_builders('00000000-0000-4000-b000-0000000000f3'))),
  0,
  'an agent is not a builder: no page'
);
select is(
  (select jsonb_array_length(public.public_builders('00000000-0000-4000-b000-0000000000f4'))),
  0,
  'a builder who is switched off has no page'
);

-- builder_listings()
select is(
  (select jsonb_array_length(public.builder_listings('00000000-0000-4000-b000-0000000000f1') -> 'homes')),
  2,
  'DB-FN-builder-listings: the builder''s two approved homes are listed, the draft is not'
);
select is(
  (select jsonb_array_length(public.builder_listings('00000000-0000-4000-b000-0000000000f1') -> 'projects')),
  2,
  'the builder''s two live projects are listed, the one under review is not'
);
select ok(
  not (public.builder_listings('00000000-0000-4000-b000-0000000000f1') -> 'homes' -> 0) ? 'owner_id'
    and not (public.builder_listings('00000000-0000-4000-b000-0000000000f1') -> 'homes' -> 0) ? 'address',
  'no owner and no street address in what a visitor reads'
);
select is(
  (select public.builder_listings('00000000-0000-4000-b000-0000000000f3')::text),
  '{"homes": [], "projects": []}',
  'an agent is not a builder: nothing is listed'
);
select is(
  (select public.builder_listings('00000000-0000-4000-b000-0000000000f4')::text),
  '{"homes": [], "projects": []}',
  'a builder who is switched off lists nothing, even with an approved home'
);

-- builder_contact()
select throws_ok(
  $$select public.builder_contact('00000000-0000-4000-b000-0000000000f1')$$,
  '42501', null, 'DB-FN-builder-contact: a visitor cannot ask for the phone'
);

reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000f2","role":"authenticated"}', true);
select throws_ok(
  $$select public.builder_contact('00000000-0000-4000-b000-0000000000f1')$$,
  '42501', null, 'a signed-in caller with no verified phone cannot ask for the phone'
);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000f1","role":"authenticated","phone":"919100000021"}', true);
select is(
  public.builder_contact('00000000-0000-4000-b000-0000000000f1'),
  '+919100000021',
  'a signed-in caller with a verified phone gets the builder''s phone'
);
select is(
  public.builder_contact('00000000-0000-4000-b000-0000000000f3'),
  null,
  'an agent''s phone is not given by the builder function'
);

select * from finish();
rollback;
