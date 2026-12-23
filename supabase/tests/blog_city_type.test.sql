-- ADR-263: blog_posts.city_key and blog_posts.property_type. Fictional data only.
-- Tests: DB-CON-blog_posts-city-type, DB-RLS-blog_posts-city-type, DB-AUDIT-content-city-type.
begin;
select plan(15);

insert into auth.users (id, email, email_confirmed_at)
values ('00000000-0000-4000-8000-0000000000ad', 'support@drizzlemarketings.com', now());
insert into auth.users (id, phone, phone_confirmed_at)
values ('00000000-0000-4000-8000-000000000001', '919000000001', now());
insert into public.cities (key, name) values ('blogtestcity', 'Blogtestcity')
  on conflict (key) do nothing;
insert into public.blog_posts (id, slug, title, excerpt, body, author_name, status, published_at)
values ('00000000-0000-4000-c600-0000000000a1', 'city-article', 'City article', 'A summary.',
  '[{"type": "paragraph", "text": "Some text."}]', 'Asha Rao', 'published', '2026-03-01 10:00:00+00');

select col_is_null('public', 'blog_posts', 'city_key', 'city_key is optional');
select col_is_null('public', 'blog_posts', 'property_type', 'property_type is optional');
select is(
  (select city_key from public.blog_posts where slug = 'city-article'),
  null,
  'an article starts with no city'
);

-- The admin sets and clears both.
set local role authenticated;
select set_config(
  'request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000ad", "role": "authenticated"}', true
);
select lives_ok(
  $$update public.blog_posts set city_key = 'blogtestcity', property_type = 'apartment' where slug = 'city-article'$$,
  'the admin sets a city and a property type'
);
select is(
  (select city_key || '/' || property_type from public.blog_posts where slug = 'city-article'),
  'blogtestcity/apartment',
  'and they read back'
);
select throws_ok(
  $$update public.blog_posts set city_key = 'nowherecity' where slug = 'city-article'$$,
  '23503', null, 'a city that is not in the cities table is refused'
);
select throws_ok(
  $$update public.blog_posts set property_type = 'flat' where slug = 'city-article'$$,
  '23514', null, 'a kind of property the search page does not accept is refused'
);
select throws_ok(
  $$insert into public.blog_posts (slug, title, author_name, city_key) values ('no-insert', 'No insert grant', 'A Writer', 'blogtestcity')$$,
  '42501', null, 'the columns are set by the save, not by insert'
);
select ok(
  exists (
    select 1 from public.audit_log
    where action = 'content.changed' and entity_id = '00000000-0000-4000-c600-0000000000a1'
      and diff = '{"change": "updated", "module": "blog", "columns": ["city_key", "property_type"]}'::jsonb
  ),
  'a save that only changes the city and kind is recorded, by column name'
);
select lives_ok(
  $$update public.blog_posts set city_key = null, property_type = null where slug = 'city-article'$$,
  'the admin clears both'
);
reset role;

-- A customer cannot change them; a visitor reads them.
set local role authenticated;
select set_config(
  'request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000000001", "role": "authenticated", "phone": "919000000001"}', true
);
select lives_ok(
  $$update public.blog_posts set city_key = 'blogtestcity' where slug = 'city-article'$$,
  'a customer''s update is accepted but matches no row'
);
reset role;
select is(
  (select city_key from public.blog_posts where slug = 'city-article'),
  null,
  'and the customer changed nothing'
);
update public.blog_posts set city_key = 'blogtestcity', property_type = 'villa' where slug = 'city-article';
set local role anon;
select is(
  (select city_key || '/' || property_type from public.blog_posts where slug = 'city-article'),
  'blogtestcity/villa',
  'a visitor reads both on a published article'
);
reset role;

-- Removing a city row never removes an article.
delete from public.cities where key = 'blogtestcity';
select is(
  (select city_key from public.blog_posts where slug = 'city-article'),
  null,
  'if a city row goes, the article stays and has no city'
);
select is(
  (select count(*) from public.blog_posts where slug = 'city-article')::int,
  1,
  'and the article is still there'
);

select * from finish();
rollback;
