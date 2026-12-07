-- ADR-239: a plot project's photos are its project images. Tests: DB-DATA-plot-photos-move, DB-FN-public-project-no-plot-images.
-- The migration's statement is run again here on fictional rows, since the migration itself ran on an empty database.
begin;
select plan(8);

insert into auth.users (id, email, email_confirmed_at)
values ('00000000-0000-4000-8000-0000000000c1', 'builder-plots@example.test', now());
insert into public.user_roles (user_id, role) values ('00000000-0000-4000-8000-0000000000c1', 'builder');
insert into public.builders (id, user_id, email, name) values
  ('00000000-0000-4000-b000-0000000000c1', '00000000-0000-4000-8000-0000000000c1', 'builder-plots@example.test', 'Kadal Plots');

insert into public.projects (
  slug, name, builder_id, locality, city, property_type, images, plot_images, moderation, published, featured, moderated_at
) values
  ('kadal-plots', 'Kadal Plots', '00000000-0000-4000-b000-0000000000c1', 'Ikkadu', 'Chennai', 'plot',
    array['p1/cover.webp'], array['p1/plot-a.webp', 'p1/plot-b.webp'], 'approved', true, true, now()),
  ('kadal-plots-bare', 'Kadal Plots Bare', '00000000-0000-4000-b000-0000000000c1', 'Ikkadu', 'Chennai', 'plot',
    '{}', array['p2/plot-a.webp'], 'approved', true, false, now()),
  ('kadal-plots-many', 'Kadal Plots Many', '00000000-0000-4000-b000-0000000000c1', 'Ikkadu', 'Chennai', 'plot',
    (select array_agg('p3/img-' || n || '.webp') from generate_series(1, 15) as n),
    (select array_agg('p3/plot-' || n || '.webp') from generate_series(1, 15) as n), 'approved', true, false, now()),
  ('kadal-tower', 'Kadal Tower', '00000000-0000-4000-b000-0000000000c1', 'Adyar', 'Chennai', 'apartment',
    array['p4/cover.webp'], array['p4/plot-a.webp'], 'approved', true, false, now());

-- The statement of the migration.
update public.projects
set images = (images || plot_images)[1:20], plot_images = '{}'
where property_type = 'plot' and cardinality(plot_images) > 0;

-- DB-DATA-plot-photos-move
select is(
  (select images from public.projects where slug = 'kadal-plots'),
  array['p1/cover.webp', 'p1/plot-a.webp', 'p1/plot-b.webp'],
  'a plot project keeps its images and gets its plot photos after them, in order'
);
select is(
  (select images from public.projects where slug = 'kadal-plots-bare'),
  array['p2/plot-a.webp'],
  'a plot project with no images gets its plot photos as its images, the first one is the cover'
);
select is(
  (select cardinality(images) from public.projects where slug = 'kadal-plots-many'),
  20,
  'the images stop at the group''s limit of 20'
);
select is(
  (select sum(cardinality(plot_images)) from public.projects where slug like 'kadal-plots%'),
  0::bigint,
  'the plot projects have no plot images left'
);
select is(
  (select plot_images from public.projects where slug = 'kadal-tower'),
  array['p4/plot-a.webp'],
  'a project that is not a plot is not touched'
);
select is(
  (select moderation || '/' || published::text || '/' || featured::text from public.projects where slug = 'kadal-plots'),
  'approved/true/true',
  'the moved project stays approved, published and featured (the database owner is not a builder''s edit)'
);

-- DB-FN-public-project-no-plot-images
select is(
  (select public.public_project('kadal-plots') -> 'project' -> 'images'),
  '["p1/cover.webp", "p1/plot-a.webp", "p1/plot-b.webp"]'::jsonb,
  'public_project gives the moved photos as the project''s images'
);
select ok(
  not ((select public.public_project('kadal-plots') -> 'project') ? 'plot_images'),
  'public_project no longer gives plot_images'
);

select * from finish();
rollback;
