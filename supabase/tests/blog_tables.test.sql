-- ADR-265 table blocks in blog articles. Tests: DB-CON-blog_block_is_valid-table, DB-FN-blog_body_text-table.
-- The vectors are the same as src/features/blog/__tests__/blog-tables.test.ts: the database function and
-- blocksToPlainText are one function. Nothing is stored except fictional articles inside the transaction.
begin;
select plan(33);

-- A valid table, and the limits.
select ok(
  public.blog_block_is_valid('{"type": "table", "header": ["Plan", "Price"], "rows": [["A", "10"], ["B", "20"]]}'::jsonb),
  'a header and two rows is valid'
);
select ok(
  public.blog_block_is_valid('{"type": "table", "header": ["", "A"], "rows": [["", ""]]}'::jsonb),
  'empty cells are valid'
);
select ok(
  public.blog_block_is_valid(jsonb_build_object('type', 'table', 'header', jsonb_build_array('a', 'b', 'c', 'd', 'e'),
    'rows', jsonb_build_array(jsonb_build_array('1', '2', '3', '4', '5')))),
  'five columns are valid'
);
select ok(
  not public.blog_block_is_valid(jsonb_build_object('type', 'table', 'header', jsonb_build_array('a', 'b', 'c', 'd', 'e', 'f'),
    'rows', jsonb_build_array(jsonb_build_array('1', '2', '3', '4', '5', '6')))),
  'six columns are refused'
);
select ok(
  not public.blog_block_is_valid('{"type": "table", "header": [], "rows": [[]]}'::jsonb),
  'no columns is refused'
);
select ok(
  public.blog_block_is_valid(jsonb_build_object('type', 'table', 'header', jsonb_build_array('a'),
    'rows', (select jsonb_agg(jsonb_build_array('x')) from generate_series(1, 30)))),
  'thirty rows are valid'
);
select ok(
  not public.blog_block_is_valid(jsonb_build_object('type', 'table', 'header', jsonb_build_array('a'),
    'rows', (select jsonb_agg(jsonb_build_array('x')) from generate_series(1, 31)))),
  'thirty-one rows are refused'
);
select ok(
  not public.blog_block_is_valid('{"type": "table", "header": ["a"], "rows": []}'::jsonb),
  'a table with no rows is refused'
);
select ok(
  not public.blog_block_is_valid('{"type": "table", "header": ["a", "b"], "rows": [["1"]]}'::jsonb),
  'a short row is refused'
);
select ok(
  not public.blog_block_is_valid('{"type": "table", "header": ["a"], "rows": [["1", "2"]]}'::jsonb),
  'a long row is refused'
);
select ok(
  not public.blog_block_is_valid('{"type": "table", "header": ["a"], "rows": ["1"]}'::jsonb),
  'a row that is not a list is refused'
);
select ok(
  not public.blog_block_is_valid('{"type": "table", "header": ["a"], "rows": [[1]]}'::jsonb),
  'a cell that is not text is refused'
);
select ok(
  not public.blog_block_is_valid('{"type": "table", "header": [null], "rows": [["1"]]}'::jsonb),
  'a null header cell is refused'
);
select ok(
  not public.blog_block_is_valid('{"type": "table", "header": "a", "rows": [["1"]]}'::jsonb),
  'a header that is not a list is refused'
);
select ok(
  not public.blog_block_is_valid('{"type": "table", "header": ["a"], "rows": "x"}'::jsonb),
  'rows that are not a list are refused'
);
select ok(
  not public.blog_block_is_valid('{"type": "table", "header": ["a"], "rows": [["1"]], "caption": "x"}'::jsonb),
  'an unknown key is refused'
);
select ok(
  not public.blog_block_is_valid('{"type": "table", "header": ["a"]}'::jsonb),
  'a table with no rows key is refused'
);
select ok(
  public.blog_block_is_valid(jsonb_build_object('type', 'table', 'header', jsonb_build_array(repeat('h', 120)),
    'rows', jsonb_build_array(jsonb_build_array(repeat('c', 300))))),
  'a header cell of 120 and a cell of 300 characters are valid'
);
select ok(
  not public.blog_block_is_valid(jsonb_build_object('type', 'table', 'header', jsonb_build_array(repeat('h', 121)),
    'rows', jsonb_build_array(jsonb_build_array('c')))),
  'a header cell of 121 characters is refused'
);
select ok(
  not public.blog_block_is_valid(jsonb_build_object('type', 'table', 'header', jsonb_build_array('h'),
    'rows', jsonb_build_array(jsonb_build_array(repeat('c', 301))))),
  'a cell of 301 characters is refused'
);
select ok(
  not public.blog_block_is_valid(jsonb_build_object('type', 'table', 'header', jsonb_build_array('h'),
    'rows', jsonb_build_array(jsonb_build_array(E'one\ntwo')))),
  'a cell with a line break is refused'
);

-- Links in cells follow ADR-169.
select ok(
  public.blog_block_is_valid('{"type": "table", "header": ["Site"], "rows": [["See [RERA](https://rera.example.gov.in/x) or [us](/blog)"]]}'::jsonb),
  'allowed links in a cell are valid'
);
select ok(
  not public.blog_block_is_valid('{"type": "table", "header": ["Site"], "rows": [["[x](http://example.com)"]]}'::jsonb),
  'a cell link that is not https is refused'
);
select ok(
  not public.blog_block_is_valid('{"type": "table", "header": ["[x](javascript:alert(1))"], "rows": [["a"]]}'::jsonb),
  'a header link that is not allowed is refused'
);
select ok(
  not public.blog_block_is_valid('{"type": "table", "header": ["Site"], "rows": [["see [note](below)"]]}'::jsonb),
  'link-shaped text that goes nowhere is refused'
);

-- The other kinds are checked as before.
select ok(
  public.blog_block_is_valid('{"type": "paragraph", "text": "Plain."}'::jsonb),
  'a paragraph is still valid'
);
select ok(
  not public.blog_block_is_valid('{"type": "chart", "header": ["a"], "rows": [["1"]]}'::jsonb),
  'an unknown kind is still refused'
);

-- The plain text reads the header, then each row left to right, links as their labels, skipping empty cells.
select is(
  public.blog_body_text('[{"type": "table", "header": ["Plan", "Price"], "rows": [["A", "10"], ["B", "20"]]}]'::jsonb),
  'Plan Price A 10 B 20',
  'a table reads in reading order'
);
select is(
  public.blog_body_text('[{"type": "table", "header": ["", "Plan"], "rows": [["Fee", "[the guide](https://example.com/g)"], ["", "x"]]}]'::jsonb),
  'Plan Fee the guide x',
  'a link reads as its label and an empty cell is skipped'
);
select is(
  public.blog_body_text('[{"type": "paragraph", "text": "Before"}, {"type": "table", "header": ["H"], "rows": [["c"]]}, {"type": "paragraph", "text": "After"}]'::jsonb),
  'Before H c After',
  'a table sits between its neighbours'
);
select is(
  public.blog_body_text('[{"type": "table", "header": ["a","b","c","d","e"], "rows": [["1","2","3","4","5"],["6","7","8","9","10"]]}]'::jsonb),
  'a b c d e 1 2 3 4 5 6 7 8 9 10',
  'five columns keep their order across rows'
);

-- The search vector and the reading time follow it.
insert into public.blog_posts (id, slug, title, excerpt, body, author_name, status, published_at)
values (
  '00000000-0000-4000-b500-0000000000b1', 'table-article', 'Table article', 'About tables.',
  '[{"type": "table", "header": ["Plan", "Where"], "rows": [["Gold", "[tablewordhere](https://uniqueaddresstable.example/p)"]]}]',
  'Asha Rao', 'published', now()
);
select is(
  (select count(*) from public.blog_posts where search_vector @@ pg_catalog.to_tsquery('simple', 'tablewordhere')),
  1::bigint,
  'a word of a cell is found'
);
select is(
  (select count(*) from public.blog_posts where search_vector @@ pg_catalog.to_tsquery('simple', 'uniqueaddresstable')),
  0::bigint,
  'a word of a cell address is not found'
);

select * from finish();
rollback;
