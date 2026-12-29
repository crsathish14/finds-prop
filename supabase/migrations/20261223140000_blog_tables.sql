-- ADR-265 (amends ADR-144): a new kind of article block, `table`: a header row and 1 to 30 rows of 1 to 5 cells.
--   {"type": "table", "header": ["Plan", "Price"], "rows": [["A", "10"], ["B", "20"]]}
-- A cell is plain text on one line (no line break); a header cell is at most 120 characters and a body cell at most 300;
-- either may be empty (a blank corner cell). A cell may hold `[label](address)` links under ADR-169's rules, checked
-- exactly as a paragraph's are. Every row has as many cells as the header.
-- This changes two functions and nothing else (no table, policy, grant or column; the grants of a replaced function stay):
--   * blog_block_is_valid knows the new kind. Every body already stored is still valid: no stored block is a table, and
--     the other kinds are checked exactly as before;
--   * blog_body_text reads a table's cells in reading order (the header, then each row left to right), each with its
--     links turned into their labels and an empty cell skipped, so the search vector, the reading time and the search
--     snippet see a table's words (the application's blocksToPlainText does the same; a test reads this file).
-- The whole body is still at most 100 blocks and 100,000 bytes (blog_body_is_valid is unchanged).
-- No stored row changes, so no row is written again. Rollback note: nothing is dropped. Fix forward with a new
-- migration that restores the two bodies of 20261124180000_blog_inline_links.sql (a stored table block would then be
-- refused the next time its row is written).

create or replace function public.blog_body_text(blocks jsonb)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select coalesce(string_agg(part.piece, ' ' order by block.block_number, part.part_number), '')
  from jsonb_array_elements(case when jsonb_typeof(blocks) = 'array' then blocks else '[]'::jsonb end)
    with ordinality as block (block_value, block_number)
  cross join lateral (
    select 0 as part_number,
      case when block.block_value ->> 'type' in ('paragraph', 'quote')
        then pg_catalog.regexp_replace(block.block_value ->> 'text', '\[([^ \t\[\]()\r\n][^\[\]()\r\n]{0,159})\]\((https://[!#-&*-;=?-Z_a-z~]+|/(?:[!#-&*-.0-;=?-Z_a-z~][!#-&*-;=?-Z_a-z~]*)?)\)', '\1', 'g')
        else block.block_value ->> 'text' end as piece
    union all select 1, block.block_value ->> 'cite'
    union all select 2, block.block_value ->> 'caption'
    union all select 3, block.block_value ->> 'alt'
    union all
    select 4 + item.item_number::integer, pg_catalog.regexp_replace(item.item_text, '\[([^ \t\[\]()\r\n][^\[\]()\r\n]{0,159})\]\((https://[!#-&*-;=?-Z_a-z~]+|/(?:[!#-&*-.0-;=?-Z_a-z~][!#-&*-;=?-Z_a-z~]*)?)\)', '\1', 'g')
    from jsonb_array_elements_text(
      case when jsonb_typeof(block.block_value -> 'items') = 'array'
        then block.block_value -> 'items' else '[]'::jsonb end
    ) with ordinality as item (item_text, item_number)
    union all
    select 100 + cell.cell_number::integer,
      nullif(pg_catalog.regexp_replace(cell.cell_text, '\[([^ \t\[\]()\r\n][^\[\]()\r\n]{0,159})\]\((https://[!#-&*-;=?-Z_a-z~]+|/(?:[!#-&*-.0-;=?-Z_a-z~][!#-&*-;=?-Z_a-z~]*)?)\)', '\1', 'g'), '')
    from jsonb_array_elements_text(
      case when jsonb_typeof(block.block_value -> 'header') = 'array'
        then block.block_value -> 'header' else '[]'::jsonb end
    ) with ordinality as cell (cell_text, cell_number)
    union all
    select 200 + (table_row.row_number::integer - 1) * 5 + cell.cell_number::integer,
      nullif(pg_catalog.regexp_replace(cell.cell_text, '\[([^ \t\[\]()\r\n][^\[\]()\r\n]{0,159})\]\((https://[!#-&*-;=?-Z_a-z~]+|/(?:[!#-&*-.0-;=?-Z_a-z~][!#-&*-;=?-Z_a-z~]*)?)\)', '\1', 'g'), '')
    from jsonb_array_elements(
      case when jsonb_typeof(block.block_value -> 'rows') = 'array'
        then block.block_value -> 'rows' else '[]'::jsonb end
    ) with ordinality as table_row (row_value, row_number)
    cross join lateral jsonb_array_elements_text(
      case when jsonb_typeof(table_row.row_value) = 'array' then table_row.row_value else '[]'::jsonb end
    ) with ordinality as cell (cell_text, cell_number)
  ) as part
  where part.piece is not null
$$;

create or replace function public.blog_block_is_valid(block jsonb)
returns boolean
language sql
immutable
parallel safe
set search_path = ''
as $$
  select coalesce(
    case when jsonb_typeof(block) <> 'object' then false else
      case block ->> 'type'
        when 'heading' then
          (block - array['type', 'level', 'text']) = '{}'::jsonb
          and jsonb_typeof(block -> 'level') = 'number' and (block ->> 'level') in ('2', '3')
          and jsonb_typeof(block -> 'text') = 'string'
          and char_length(btrim(block ->> 'text')) between 1 and 160
        when 'paragraph' then
          (block - array['type', 'text']) = '{}'::jsonb
          and jsonb_typeof(block -> 'text') = 'string'
          and char_length(btrim(block ->> 'text')) between 1 and 5000
          and not exists (
            select 1 from regexp_matches(block ->> 'text', '\[([^\[\]]*)\]\(([^)]*)\)', 'g') as link (part)
            where not (
              link.part[1] ~ '^[^ \t\[\]()\r\n][^\[\]()\r\n]{0,159}$'
              and char_length(link.part[2]) <= 2000
              and (link.part[2] ~ '^https://[a-zA-Z0-9-]+(\.[a-zA-Z0-9-]+)+(:[0-9]{1,5})?([/?#][!#-&*-;=?-Z_a-z~]*)?$'
                or link.part[2] ~ '^/([!#-&*-.0-;=?-Z_a-z~][!#-&*-;=?-Z_a-z~]*)?$')
            )
          )
        when 'list' then
          (block - array['type', 'ordered', 'items']) = '{}'::jsonb
          and jsonb_typeof(block -> 'ordered') = 'boolean'
          and case when jsonb_typeof(block -> 'items') = 'array' then
            jsonb_array_length(block -> 'items') between 1 and 50
            and not exists (
              select 1 from jsonb_array_elements(block -> 'items') as item (entry)
              where jsonb_typeof(item.entry) <> 'string'
                or char_length(btrim(item.entry #>> '{}')) not between 1 and 500
                or exists (
                  select 1 from regexp_matches(item.entry #>> '{}', '\[([^\[\]]*)\]\(([^)]*)\)', 'g') as link (part)
                  where not (
                    link.part[1] ~ '^[^ \t\[\]()\r\n][^\[\]()\r\n]{0,159}$'
                    and char_length(link.part[2]) <= 2000
                    and (link.part[2] ~ '^https://[a-zA-Z0-9-]+(\.[a-zA-Z0-9-]+)+(:[0-9]{1,5})?([/?#][!#-&*-;=?-Z_a-z~]*)?$'
                      or link.part[2] ~ '^/([!#-&*-.0-;=?-Z_a-z~][!#-&*-;=?-Z_a-z~]*)?$')
                  )
                )
            )
          else false end
        when 'quote' then
          (block - array['type', 'text', 'cite']) = '{}'::jsonb
          and jsonb_typeof(block -> 'text') = 'string'
          and char_length(btrim(block ->> 'text')) between 1 and 1000
          and not exists (
            select 1 from regexp_matches(block ->> 'text', '\[([^\[\]]*)\]\(([^)]*)\)', 'g') as link (part)
            where not (
              link.part[1] ~ '^[^ \t\[\]()\r\n][^\[\]()\r\n]{0,159}$'
              and char_length(link.part[2]) <= 2000
              and (link.part[2] ~ '^https://[a-zA-Z0-9-]+(\.[a-zA-Z0-9-]+)+(:[0-9]{1,5})?([/?#][!#-&*-;=?-Z_a-z~]*)?$'
                or link.part[2] ~ '^/([!#-&*-.0-;=?-Z_a-z~][!#-&*-;=?-Z_a-z~]*)?$')
            )
          )
          and (not jsonb_exists(block, 'cite') or (jsonb_typeof(block -> 'cite') = 'string'
            and char_length(btrim(block ->> 'cite')) between 1 and 120))
        when 'table' then
          case when jsonb_typeof(block -> 'header') = 'array' and jsonb_typeof(block -> 'rows') = 'array' then
            (block - array['type', 'header', 'rows']) = '{}'::jsonb
            and jsonb_array_length(block -> 'header') between 1 and 5
            and jsonb_array_length(block -> 'rows') between 1 and 30
            and not exists (
              select 1 from jsonb_array_elements(block -> 'header') as head_cell (entry)
              where not (
                jsonb_typeof(head_cell.entry) = 'string'
                and char_length(btrim(head_cell.entry #>> '{}')) <= 120
                and (head_cell.entry #>> '{}') !~ '[\r\n]'
                and not exists (
                  select 1 from regexp_matches(head_cell.entry #>> '{}', '\[([^\[\]]*)\]\(([^)]*)\)', 'g') as link (part)
                  where not (
                    link.part[1] ~ '^[^ \t\[\]()\r\n][^\[\]()\r\n]{0,159}$'
                    and char_length(link.part[2]) <= 2000
                    and (link.part[2] ~ '^https://[a-zA-Z0-9-]+(\.[a-zA-Z0-9-]+)+(:[0-9]{1,5})?([/?#][!#-&*-;=?-Z_a-z~]*)?$'
                      or link.part[2] ~ '^/([!#-&*-.0-;=?-Z_a-z~][!#-&*-;=?-Z_a-z~]*)?$')
                  )
                )
              )
            )
            and not exists (
              select 1 from jsonb_array_elements(block -> 'rows') as table_row (entry)
              where not (
                jsonb_typeof(table_row.entry) = 'array'
                and case when jsonb_typeof(table_row.entry) = 'array' then
                  jsonb_array_length(table_row.entry) = jsonb_array_length(block -> 'header')
                  and not exists (
                    select 1 from jsonb_array_elements(table_row.entry) as body_cell (entry)
                    where not (
                      jsonb_typeof(body_cell.entry) = 'string'
                      and char_length(btrim(body_cell.entry #>> '{}')) <= 300
                      and (body_cell.entry #>> '{}') !~ '[\r\n]'
                      and not exists (
                        select 1 from regexp_matches(body_cell.entry #>> '{}', '\[([^\[\]]*)\]\(([^)]*)\)', 'g') as link (part)
                        where not (
                          link.part[1] ~ '^[^ \t\[\]()\r\n][^\[\]()\r\n]{0,159}$'
                          and char_length(link.part[2]) <= 2000
                          and (link.part[2] ~ '^https://[a-zA-Z0-9-]+(\.[a-zA-Z0-9-]+)+(:[0-9]{1,5})?([/?#][!#-&*-;=?-Z_a-z~]*)?$'
                            or link.part[2] ~ '^/([!#-&*-.0-;=?-Z_a-z~][!#-&*-;=?-Z_a-z~]*)?$')
                        )
                      )
                    )
                  )
                else false end
              )
            )
          else false end
        when 'image' then
          (block - array['type', 'path', 'alt', 'caption']) = '{}'::jsonb
          and jsonb_typeof(block -> 'path') = 'string'
          and (block ->> 'path') ~ '^blog/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[a-z0-9-]{1,40}\.(png|jpg|webp)$'
          and jsonb_typeof(block -> 'alt') = 'string'
          and char_length(btrim(block ->> 'alt')) between 1 and 200
          and (not jsonb_exists(block, 'caption') or (jsonb_typeof(block -> 'caption') = 'string'
            and char_length(btrim(block ->> 'caption')) between 1 and 200))
        else false
      end
    end,
    false
  )
$$;
