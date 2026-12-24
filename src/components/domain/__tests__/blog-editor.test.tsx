// @vitest-environment jsdom
import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderWithMessages } from "../../../../tests/render-intl";
import { BlogBlockEditor, emptyBlock } from "../blog-block-editor";
import type { BlogBlock } from "../blog-blocks";

const imageUrl = (path: string) => `/pictures/${path}.svg`;

const BLOCKS: BlogBlock[] = [
  { type: "heading", level: 2, text: "Section" },
  { type: "paragraph", text: "Some words." },
  { type: "list", ordered: false, items: ["One", "Two"] },
  { type: "quote", text: "Quoted.", cite: "Someone" },
  { type: "image", path: "home-a", alt: "A flat", caption: "Caption" },
];

function setup(
  blocks: BlogBlock[] = BLOCKS,
  props: Partial<Parameters<typeof BlogBlockEditor>[0]> = {},
) {
  const onChange = vi.fn();
  const onChooseImage = vi.fn();
  renderWithMessages(
    <BlogBlockEditor
      blocks={blocks}
      onChange={onChange}
      imageUrl={imageUrl}
      onChooseImage={onChooseImage}
      {...props}
    />,
  );
  return { onChange, onChooseImage };
}

describe("BlogBlockEditor: writing the body of an article (ADR-144)", () => {
  it("names each block by its place and kind, and every button by the block it acts on", () => {
    setup();
    expect(screen.getByRole("group", { name: "Block 3: List" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Move block 3 up" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Delete block 3" })).toBeEnabled();
  });

  it("turns off Move up on the first block and Move down on the last", () => {
    setup();
    expect(screen.getByRole("button", { name: "Move block 1 up" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Move block 5 down" })).toBeDisabled();
  });

  it("moves a block up and down by swapping it with its neighbour", () => {
    const { onChange } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Move block 2 up" }));
    expect((onChange.mock.calls[0]?.[0] as BlogBlock[]).map((block) => block.type)).toEqual([
      "paragraph",
      "heading",
      "list",
      "quote",
      "image",
    ]);
    fireEvent.click(screen.getByRole("button", { name: "Move block 4 down" }));
    expect((onChange.mock.calls[1]?.[0] as BlogBlock[]).map((block) => block.type)).toEqual([
      "heading",
      "paragraph",
      "list",
      "image",
      "quote",
    ]);
  });

  it("deletes a block and keeps the others in order", () => {
    const { onChange } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Delete block 2" }));
    expect((onChange.mock.calls[0]?.[0] as BlogBlock[]).map((block) => block.type)).toEqual([
      "heading",
      "list",
      "quote",
      "image",
    ]);
  });

  it("adds a block of each kind at the end, starting empty", () => {
    const { onChange } = setup([]);
    const kinds = ["heading", "paragraph", "list", "quote", "image"] as const;
    const labels = ["Add heading", "Add paragraph", "Add list", "Add quote", "Add picture"];
    labels.forEach((label, index) => {
      fireEvent.click(screen.getByRole("button", { name: label }));
      expect(onChange).toHaveBeenLastCalledWith([emptyBlock(kinds[index] as BlogBlock["type"])]);
    });
    expect(emptyBlock("heading")).toEqual({ type: "heading", level: 2, text: "" });
    expect(emptyBlock("image")).toEqual({ type: "image", path: "", alt: "" });
  });

  it("says there is no text yet when the body is empty", () => {
    setup([]);
    expect(screen.getByText(/no text yet/i)).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });

  it("writes into a paragraph, a heading and a quote's credit", () => {
    const { onChange } = setup();
    fireEvent.change(screen.getByDisplayValue("Some words."), { target: { value: "New words." } });
    expect(onChange.mock.calls[0]?.[0][1]).toEqual({ type: "paragraph", text: "New words." });
    fireEvent.change(screen.getByDisplayValue("Section"), { target: { value: "Renamed" } });
    expect(onChange.mock.calls[1]?.[0][0]).toEqual({ type: "heading", level: 2, text: "Renamed" });
    fireEvent.change(screen.getByDisplayValue("Someone"), { target: { value: "Someone else" } });
    expect(onChange.mock.calls[2]?.[0][3]).toEqual({
      type: "quote",
      text: "Quoted.",
      cite: "Someone else",
    });
  });

  it("changes a heading's size and a list's style, and takes a list a line to an item", () => {
    const { onChange } = setup();
    fireEvent.click(
      within(screen.getByRole("radiogroup", { name: "Heading size of block 1" })).getByRole(
        "radio",
        {
          name: "Sub-heading",
        },
      ),
    );
    expect(onChange.mock.calls[0]?.[0][0]).toMatchObject({ type: "heading", level: 3 });
    fireEvent.click(
      within(screen.getByRole("radiogroup", { name: "List style of block 3" })).getByRole("radio", {
        name: "Numbers",
      }),
    );
    expect(onChange.mock.calls[1]?.[0][2]).toMatchObject({ type: "list", ordered: true });
    fireEvent.change(screen.getByDisplayValue(/One/), { target: { value: "One\nTwo\nThree" } });
    expect(onChange.mock.calls[2]?.[0][2]).toMatchObject({ items: ["One", "Two", "Three"] });
  });

  it("asks the page to choose a picture, and needs the description", () => {
    const { onChooseImage, onChange } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Replace picture" }));
    expect(onChooseImage).toHaveBeenCalledWith(4);
    fireEvent.change(screen.getByDisplayValue("A flat"), { target: { value: "A bright flat" } });
    expect(onChange.mock.calls[0]?.[0][4]).toMatchObject({ alt: "A bright flat" });
    expect(screen.getByText("Describe the picture")).toBeInTheDocument();
  });

  it("offers Choose picture for a picture block that has none yet", () => {
    setup([{ type: "image", path: "", alt: "" }]);
    expect(screen.getByRole("button", { name: "Choose picture" })).toBeInTheDocument();
  });

  it("ties a block's problem to its box, and counts the blocks used", () => {
    setup(BLOCKS, { errors: { 1: "Write some text or delete this block." } });
    expect(screen.getByText("Write some text or delete this block.")).toBeInTheDocument();
    expect(screen.getByDisplayValue("Some words.")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText("5 of 100 blocks used.")).toBeInTheDocument();
  });

  it("turns the Add buttons off when the article is full, and says why", () => {
    setup(BLOCKS.slice(0, 2), { max: 2 });
    expect(screen.getByRole("button", { name: "Add paragraph" })).toBeDisabled();
    expect(screen.getByText(/used all 2 blocks/)).toBeInTheDocument();
  });

  it("turns everything off while saving", () => {
    setup(BLOCKS.slice(0, 2), { disabled: true });
    expect(screen.getByRole("button", { name: "Add heading" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Delete block 1" })).toBeDisabled();
    expect(screen.getByDisplayValue("Some words.")).toBeDisabled();
  });
});

describe("BlogBlockEditor: a table block (ADR-265)", () => {
  const TABLE: BlogBlock = { type: "table", header: ["A", "B"], rows: [["1", "2"]] };

  it("starts a new table with two columns and one row, all empty", () => {
    expect(emptyBlock("table")).toEqual({ type: "table", header: ["", ""], rows: [["", ""]] });
    const { onChange } = setup([]);
    fireEvent.click(screen.getByRole("button", { name: "Add table" }));
    expect(onChange).toHaveBeenLastCalledWith([emptyBlock("table")]);
  });

  it("puts the grid in its own keyboard-reachable scrolling box", () => {
    setup([TABLE]);
    const box = screen.getByRole("region", { name: /Block 1: the table's boxes/ });
    expect(box.getAttribute("tabindex")).toBe("0");
    expect(box.className).toContain("overflow-x-auto");
  });

  it("names every box by its block, row and column", () => {
    setup([TABLE]);
    expect(screen.getByLabelText("Block 1, heading of column 2")).toHaveValue("B");
    expect(screen.getByLabelText("Block 1, row 1, column 1")).toHaveValue("1");
  });

  it("writes into a heading box and a cell", () => {
    const { onChange } = setup([TABLE]);
    fireEvent.change(screen.getByLabelText("Block 1, heading of column 1"), {
      target: { value: "Plan" },
    });
    expect(onChange.mock.calls[0]?.[0][0]).toEqual({
      type: "table",
      header: ["Plan", "B"],
      rows: [["1", "2"]],
    });
    fireEvent.change(screen.getByLabelText("Block 1, row 1, column 2"), {
      target: { value: "two" },
    });
    expect(onChange.mock.calls[1]?.[0][0]).toEqual({
      type: "table",
      header: ["A", "B"],
      rows: [["1", "two"]],
    });
  });

  it("adds and deletes rows and columns, keeping every row as wide as the header", () => {
    const { onChange } = setup([TABLE]);
    fireEvent.click(screen.getByRole("button", { name: "Add row" }));
    expect(onChange.mock.calls[0]?.[0][0].rows).toEqual([
      ["1", "2"],
      ["", ""],
    ]);
    fireEvent.click(screen.getByRole("button", { name: "Add column" }));
    expect(onChange.mock.calls[1]?.[0][0]).toEqual({
      type: "table",
      header: ["A", "B", ""],
      rows: [["1", "2", ""]],
    });
    fireEvent.click(screen.getByRole("button", { name: "Delete column 1 of block 1" }));
    expect(onChange.mock.calls[2]?.[0][0]).toEqual({ type: "table", header: ["B"], rows: [["2"]] });
  });

  it("keeps at least one row and one column", () => {
    setup([{ type: "table", header: ["A"], rows: [["1"]] }]);
    expect(screen.getByRole("button", { name: "Delete row 1 of block 1" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Delete column 1 of block 1" })).toBeDisabled();
  });

  it("turns Add row off at 30 rows and Add column off at 5 columns", () => {
    setup([
      {
        type: "table",
        header: ["a", "b", "c", "d", "e"],
        rows: Array.from({ length: 30 }, () => ["", "", "", "", ""]),
      },
    ]);
    expect(screen.getByRole("button", { name: "Add row" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Add column" })).toBeDisabled();
    expect(screen.getByText("5 columns and 30 rows.")).toBeInTheDocument();
  });

  it("turns every box and button off while saving", () => {
    setup([TABLE], { disabled: true });
    expect(screen.getByLabelText("Block 1, row 1, column 1")).toBeDisabled();
    expect(screen.getByRole("button", { name: "Add row" })).toBeDisabled();
  });

  it("shows the block's error next to the table", () => {
    setup([TABLE], { errors: { 0: "Check the links." } });
    expect(screen.getByRole("alert")).toHaveTextContent("Check the links.");
  });
});

describe("BlogBlockEditor: Key points and Also read blocks (ADR-266)", () => {
  const CHOICES = [
    { id: "00000000-0000-4000-8000-0000000000a1", title: "Registration charges explained" },
    { id: "00000000-0000-4000-8000-0000000000a2", title: "How to check a title deed" },
  ];

  it("starts a Key points block with three empty lines and an Also read block with no article", () => {
    expect(emptyBlock("key_points")).toEqual({ type: "key_points", items: ["", "", ""] });
    expect(emptyBlock("also_read")).toEqual({ type: "also_read", post_id: "" });
    const { onChange } = setup([]);
    fireEvent.click(screen.getByRole("button", { name: "Add key points" }));
    expect(onChange).toHaveBeenLastCalledWith([emptyBlock("key_points")]);
    fireEvent.click(screen.getByRole("button", { name: "Add also read" }));
    expect(onChange).toHaveBeenLastCalledWith([emptyBlock("also_read")]);
  });

  it("writes Key points one line each, with the limits in the hint", () => {
    const { onChange } = setup([{ type: "key_points", items: ["One", "Two", "Three"] }]);
    expect(screen.getByRole("group", { name: "Block 1: Key points" })).toBeInTheDocument();
    expect(screen.getByText(/3 to 5 points, up to 200 characters each/)).toBeInTheDocument();
    const box = screen.getByDisplayValue(/One/);
    fireEvent.change(box, { target: { value: "One\nTwo\nThree\nFour" } });
    expect(onChange).toHaveBeenLastCalledWith([
      { type: "key_points", items: ["One", "Two", "Three", "Four"] },
    ]);
  });

  it("offers the published articles to pick from and stores only the id", () => {
    const { onChange } = setup([{ type: "also_read", post_id: "" }], { alsoReadChoices: CHOICES });
    expect(screen.getByRole("group", { name: "Block 1: Also read" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("combobox"));
    fireEvent.click(screen.getByRole("option", { name: "How to check a title deed" }));
    expect(onChange).toHaveBeenLastCalledWith([
      { type: "also_read", post_id: "00000000-0000-4000-8000-0000000000a2" },
    ]);
  });

  it("says so when the picked article is no longer in the list of published ones", () => {
    setup([{ type: "also_read", post_id: "00000000-0000-4000-8000-0000000000ff" }], {
      alsoReadChoices: CHOICES,
    });
    expect(screen.getByRole("combobox")).toHaveTextContent(
      "This article is not published any more",
    );
  });
});
