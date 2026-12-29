-- ADR-266 Key points and Also read blocks in blog articles.
-- Tests: DB-CON-blog_block_is_valid-key-points, DB-CON-blog_block_is_valid-also-read, DB-FN-blog_body_text-key-points.
-- The vectors are the same as src/features/blog/__tests__/blog-key-points.test.ts. Nothing is stored except fictional
-- articles inside the transaction.
begin;
select plan(29);

-- Key points: 3 to 5 lines.
select ok(
  public.blog_block_is_valid('{"type": "key_points", "items": ["One", "Two", "Three"]}'::jsonb),
  'three lines are valid'
);
select ok(
  public.blog_block_is_valid('{"type": "key_points", "items": ["1", "2", "3", "4", "5"]}'::jsonb),
  'five lines are valid'
);
select ok(
  not public.blog_block_is_valid('{"type": "key_points", "items": ["One", "Two"]}'::jsonb),
  'two lines are refused'
);
select ok(
  not public.blog_block_is_valid('{"type": "key_points", "items": ["1", "2", "3", "4", "5", "6"]}'::jsonb),
  'six lines are refused'
);
select ok(
  not public.blog_block_is_valid('{"type": "key_points", "items": ["One", "", "Three"]}'::jsonb),
  'an empty line is refused'
);
select ok(
  not public.blog_block_is_valid('{"type": "key_points", "items": ["One", "   ", "Three"]}'::jsonb),
  'a line of spaces is refused'
);
select ok(
  not public.blog_block_is_valid('{"type": "key_points", "items": ["One", 2, "Three"]}'::jsonb),
  'a line that is not text is refused'
);
select ok(
  not public.blog_block_is_valid(jsonb_build_object('type', 'key_points', 'items', jsonb_build_array('One', 'Two', 'x' || repeat('y', 200)))),
  'a line of 201 characters is refused'
);
select ok(
  public.blog_block_is_valid(jsonb_build_object('type', 'key_points', 'items', jsonb_build_array('One', 'Two', repeat('y', 200)))),
  'a line of 200 characters is valid'
);
select ok(
  not public.blog_block_is_valid(jsonb_build_object('type', 'key_points', 'items', jsonb_build_array('One', E'Two\nlines', 'Three'))),
  'a line with a line break is refused'
);
select ok(
  not public.blog_block_is_valid('{"type": "key_points", "items": ["One", "Two", "Three"], "title": "x"}'::jsonb),
  'an extra key is refused'
);
select ok(
  not public.blog_block_is_valid('{"type": "key_points", "items": "One"}'::jsonb),
  'items that are not a list are refused'
);
select ok(
  not public.blog_block_is_valid('{"type": "key_points"}'::jsonb),
  'a block with no items is refused'
);
select ok(
  public.blog_block_is_valid('{"type": "key_points", "items": ["See [RERA](https://rera.example.gov.in/x)", "Or [us](/blog)", "Three"]}'::jsonb),
  'allowed links in a line are valid'
);
select ok(
  not public.blog_block_is_valid('{"type": "key_points", "items": ["[x](http://example.com)", "Two", "Three"]}'::jsonb),
  'a line link that is not https is refused'
);
select ok(
  not public.blog_block_is_valid('{"type": "key_points", "items": ["see [note](below)", "Two", "Three"]}'::jsonb),
  'link-shaped text that goes nowhere is refused'
);

-- Also read: the id of another article, nothing else.
select ok(
  public.blog_block_is_valid('{"type": "also_read", "post_id": "00000000-0000-4000-b600-0000000000a1"}'::jsonb),
  'an article id is valid'
);
select ok(
  not public.blog_block_is_valid('{"type": "also_read", "post_id": "not-an-id"}'::jsonb),
  'an id that is not a uuid is refused'
);
select ok(
  not public.blog_block_is_valid('{"type": "also_read", "post_id": "00000000-0000-4000-B600-0000000000A1"}'::jsonb),
  'an upper-case id is refused (the application stores lower case)'
);
select ok(
  not public.blog_block_is_valid('{"type": "also_read", "post_id": 5}'::jsonb),
  'an id that is not text is refused'
);
select ok(
  not public.blog_block_is_valid('{"type": "also_read"}'::jsonb),
  'a block with no id is refused'
);
select ok(
  not public.blog_block_is_valid('{"type": "also_read", "post_id": "00000000-0000-4000-b600-0000000000a1", "title": "Copied"}'::jsonb),
  'a copied title is refused: only the id is stored'
);

-- The other kinds are checked as before.
select ok(
  public.blog_block_is_valid('{"type": "paragraph", "text": "Plain."}'::jsonb),
  'a paragraph is still valid'
);
select ok(
  public.blog_block_is_valid('{"type": "table", "header": ["a"], "rows": [["1"]]}'::jsonb),
  'a table is still valid'
);
select ok(
  not public.blog_block_is_valid('{"type": "chart", "items": ["a", "b", "c"]}'::jsonb),
  'an unknown kind is still refused'
);

-- The plain text: Key points lines count (links as their labels); an Also read block adds nothing.
select is(
  public.blog_body_text('[{"type": "key_points", "items": ["First point", "See [the guide](https://example.com/g)", "Third"]}]'::jsonb),
  'First point See the guide Third',
  'Key points read like list items, a link as its label'
);
select is(
  public.blog_body_text('[{"type": "paragraph", "text": "Before"}, {"type": "also_read", "post_id": "00000000-0000-4000-b600-0000000000a1"}, {"type": "paragraph", "text": "After"}]'::jsonb),
  'Before After',
  'an Also read block adds no words'
);

-- The search vector: another article's title never enters this article's search text.
insert into public.blog_posts (id, slug, title, excerpt, body, author_name, status, published_at)
values (
  '00000000-0000-4000-b600-0000000000a1', 'target-article', 'Zebrauniquetitle guide', 'About the target.',
  '[{"type": "paragraph", "text": "Target body."}]', 'Asha Rao', 'published', now()
);
insert into public.blog_posts (id, slug, title, excerpt, body, author_name, status, published_at)
values (
  '00000000-0000-4000-b600-0000000000b1', 'pointing-article', 'Pointing article', 'About pointing.',
  '[{"type": "key_points", "items": ["Keypointwordhere first", "Second", "Third"]}, {"type": "also_read", "post_id": "00000000-0000-4000-b600-0000000000a1"}]',
  'Asha Rao', 'published', now()
);
select is(
  (select count(*) from public.blog_posts where search_vector @@ pg_catalog.to_tsquery('simple', 'keypointwordhere')),
  1::bigint,
  'a word of a Key points line is found'
);
select is(
  (select array_agg(slug order by slug) from public.blog_posts where search_vector @@ pg_catalog.to_tsquery('simple', 'zebrauniquetitle')),
  array['target-article'],
  'the linked article''s title finds only the linked article, never the article that points at it'
);

select * from finish();
rollback;
