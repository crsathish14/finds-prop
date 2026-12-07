-- ADR-238: the project page's read gives the builder's plot photos. Test: DB-FN-public-project-plot-images.
-- Fictional data only.
begin;
select plan(4);

insert into auth.users (id, email, email_confirmed_at)
values ('00000000-0000-4000-8000-0000000000c1', 'builder-plots@example.test', now());
insert into public.user_roles (user_id, role) values ('00000000-0000-4000-8000-0000000000c1', 'builder');
insert into public.builders (id, user_id, email, name) values
  ('00000000-0000-4000-b000-0000000000c1', '00000000-0000-4000-8000-0000000000c1', 'builder-plots@example.test', 'Kadal Plots');

insert into public.projects (slug, name, builder_id, locality, city, plot_images, moderation, published, moderated_at) values
  ('kadal-plots', 'Kadal Plots', '00000000-0000-4000-b000-0000000000c1', 'Ikkadu', 'Chennai',
    array['project-media/p1/plot-a.webp', 'project-media/p1/plot-b.webp'], 'approved', true, now()),
  ('kadal-no-plots', 'Kadal No Plots', '00000000-0000-4000-b000-0000000000c1', 'Ikkadu', 'Chennai',
    '{}', 'approved', true, now()),
  ('kadal-plots-pending', 'Kadal Plots Pending', '00000000-0000-4000-b000-0000000000c1', 'Ikkadu', 'Chennai',
    array['project-media/p2/plot-a.webp'], 'pending', false, null);

select is(
  public.public_project('kadal-plots') -> 'project' -> 'plot_images',
  '["project-media/p1/plot-a.webp", "project-media/p1/plot-b.webp"]'::jsonb,
  'public_project gives the plot photos, in the order the builder put them'
);
select is(
  public.public_project('kadal-no-plots') -> 'project' -> 'plot_images',
  '[]'::jsonb,
  'a project with no plot photos gives an empty list, not null'
);
select is(
  public.public_project('kadal-plots-pending'),
  null::jsonb,
  'a project that is not approved and published still gives nothing, plot photos included'
);
select is(
  (public.public_project('kadal-plots') -> 'project' ->> 'elevations'),
  null,
  'the elevation pictures are still not given'
);

select * from finish();
rollback;
