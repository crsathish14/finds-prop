import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { LINK_PATTERN_SOURCE } from "@/lib/inline-links";
import { blocksToPlainText, excerptFromBlocks, readMinutesOf } from "../body-text";
import {
  TABLE_CELL_MAX,
  TABLE_COLUMNS_MAX,
  TABLE_HEADER_CELL_MAX,
  TABLE_ROWS_MAX,
} from "../constants";
import { blockSchema, bodySchema, storedBodySchema, type Block } from "../schemas";
import { parseBody } from "../view";

const table = (header: string[], rows: string[][]) => ({ type: "table", header, rows });
const row = (width: number, cell = "x"): string[] => Array.from({ length: width }, () => cell);

describe("UT-blog-tables-schema: the table block (ADR-265)", () => {
  it("accepts a header and rows, and keeps them as typed", () => {
    const block = table(
      ["Plan", "Price"],
      [
        ["A", "10"],
        ["B", ""],
      ],
    );
    expect(blockSchema.parse(block)).toEqual(block);
    expect(bodySchema.safeParse([block]).success).toBe(true);
  });

  it("accepts 5 columns and 30 rows and refuses more", () => {
    expect(
      blockSchema.safeParse(
        table(
          row(5, "h"),
          Array.from({ length: 30 }, () => row(5)),
        ),
      ).success,
    ).toBe(true);
    expect(blockSchema.safeParse(table(row(TABLE_COLUMNS_MAX + 1), [row(6)])).success).toBe(false);
    expect(
      blockSchema.safeParse(
        table(
          row(2),
          Array.from({ length: TABLE_ROWS_MAX + 1 }, () => row(2)),
        ),
      ).success,
    ).toBe(false);
    expect(blockSchema.safeParse(table([], [[]])).success).toBe(false);
    expect(blockSchema.safeParse(table(row(2), [])).success).toBe(false);
  });

  it("refuses a row whose cells do not match the header", () => {
    expect(blockSchema.safeParse(table(row(2), [row(1)])).success).toBe(false);
    expect(blockSchema.safeParse(table(row(2), [row(3)])).success).toBe(false);
  });

  it("holds cells to their limits and to one line", () => {
    expect(
      blockSchema.safeParse(
        table(["h".repeat(TABLE_HEADER_CELL_MAX)], [["c".repeat(TABLE_CELL_MAX)]]),
      ).success,
    ).toBe(true);
    expect(
      blockSchema.safeParse(table(["h".repeat(TABLE_HEADER_CELL_MAX + 1)], [["c"]])).success,
    ).toBe(false);
    expect(blockSchema.safeParse(table(["h"], [["c".repeat(TABLE_CELL_MAX + 1)]])).success).toBe(
      false,
    );
    expect(blockSchema.safeParse(table(["h"], [["one\ntwo"]])).success).toBe(false);
  });

  it("tidies spaces in a cell the way other text is tidied", () => {
    expect(blockSchema.parse(table([" a   b "], [["  c "]]))).toEqual(table(["a b"], [["c"]]));
  });

  it("refuses an unknown key and a cell that is not text", () => {
    expect(blockSchema.safeParse({ ...table(["a"], [["b"]]), caption: "x" }).success).toBe(false);
    expect(blockSchema.safeParse(table(["a"], [[1 as unknown as string]])).success).toBe(false);
  });

  it("checks links in cells like a paragraph's, and reads a stored body that holds a bad one", () => {
    expect(
      blockSchema.safeParse(table(["Site"], [["[a](https://example.com/x) and [b](/c)"]])).success,
    ).toBe(true);
    for (const bad of ["[x](http://example.com)", "[note](below)", "[](https://example.com)"]) {
      expect(blockSchema.safeParse(table(["Site"], [[bad]])).success).toBe(false);
      expect(blockSchema.safeParse(table([bad], [["fine"]])).success).toBe(false);
      expect(storedBodySchema.safeParse([table(["Site"], [[bad]])]).success).toBe(true);
    }
  });

  it("reads a stored table back as blocks", () => {
    const block = table(["a"], [["b"]]);
    expect(parseBody([block] as never)).toEqual([block]);
  });
});

describe("UT-blog-tables-text: the words of a table (ADR-265)", () => {
  // The same vectors as supabase/tests/blog_tables.test.sql: blog_body_text and blocksToPlainText are one function.
  it("reads the header, then each row left to right", () => {
    const blocks = [
      table(
        ["Plan", "Price"],
        [
          ["A", "10"],
          ["B", "20"],
        ],
      ),
    ] as Block[];
    expect(blocksToPlainText(blocks)).toBe("Plan Price A 10 B 20");
  });

  it("reads a link as its label and skips an empty cell", () => {
    const blocks = [
      table(
        ["", "Plan"],
        [
          ["Fee", "[the guide](https://example.com/g)"],
          ["", "x"],
        ],
      ),
    ] as Block[];
    expect(blocksToPlainText(blocks)).toBe("Plan Fee the guide x");
  });

  it("sits between its neighbours and keeps five columns in order", () => {
    const blocks = [
      { type: "paragraph", text: "Before" },
      table(["H"], [["c"]]),
      { type: "paragraph", text: "After" },
    ] as Block[];
    expect(blocksToPlainText(blocks)).toBe("Before H c After");
    expect(
      blocksToPlainText([
        table(
          ["a", "b", "c", "d", "e"],
          [
            ["1", "2", "3", "4", "5"],
            ["6", "7", "8", "9", "10"],
          ],
        ),
      ] as Block[]),
    ).toBe("a b c d e 1 2 3 4 5 6 7 8 9 10");
  });

  it("counts a table in the reading time and the excerpt, never an address", () => {
    const words = Array.from({ length: 450 }, (_, index) => `w${index}`);
    const blocks = [
      table(["h"], [[words.join(" ").slice(0, 290)]]),
      table(["h"], [[words.join(" ").slice(0, 290)]]),
    ] as Block[];
    expect(readMinutesOf(blocks)).toBeGreaterThanOrEqual(1);
    expect(
      excerptFromBlocks([table(["Where"], [["[RERA](https://rera.example.gov.in/p)"]])] as Block[]),
    ).toBe("Where RERA");
  });
});

describe("UT-blog-tables-migration-parity: the database reads a table the way the code does", () => {
  const SQL = readFileSync(
    join(process.cwd(), "supabase/migrations/20261223140000_blog_tables.sql"),
    "utf8",
  );

  it("strips the same link pattern in every cell (header and body)", () => {
    expect(SQL.split(`'${LINK_PATTERN_SOURCE}'`).length - 1).toBe(4);
  });

  it("checks a cell's links with the same three rules as a paragraph", () => {
    // A header cell, a body cell, a paragraph, a list item and a quote.
    expect(SQL.split("select 1 from regexp_matches(").length - 1).toBe(5);
    expect(SQL.split("char_length(link.part[2]) <= 2000").length - 1).toBe(5);
  });

  it("reads a cell as one line of text, the header first then row by row, skipping an empty cell", () => {
    expect(SQL).toContain("!~ '[\\r\\n]'");
    expect(SQL).toContain("select 100 + cell.cell_number::integer");
    expect(SQL).toContain(
      "select 200 + (table_row.row_number::integer - 1) * 5 + cell.cell_number::integer",
    );
    expect(SQL.split("nullif(pg_catalog.regexp_replace(").length - 1).toBe(2);
  });
});
