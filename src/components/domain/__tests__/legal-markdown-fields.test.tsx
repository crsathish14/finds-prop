// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { LegalMarkdownFields, type LegalMarkdownWords } from "../legal-markdown-fields";
import { LegalMarkdownPreview } from "../legal-markdown-preview";

const WORDS: LegalMarkdownWords = {
  paste: {
    title: "Page text",
    description: "Write or paste the page.",
    label: "Page text (Markdown)",
    hint: "Use ## for each heading.",
    placeholder: "A short summary.",
  },
  help: {
    summary: "What the page understands",
    items: ["A ## line is a heading.", "A - line is an item."],
  },
  ai: {
    intro: "Wrote it with an AI tool?",
    copy: "Copy the AI prompt",
    copied: "Prompt copied.",
    copyFailed: "Could not copy.",
    show: "Show the prompt",
    promptLabel: "The AI prompt",
  },
  errors: { title: "Fix these before you save" },
  warnings: { title: "Changes made" },
  status: "1 change and 1 problem in the text.",
};

function fields(props: Partial<React.ComponentProps<typeof LegalMarkdownFields>> = {}) {
  const onChange = vi.fn();
  render(
    <LegalMarkdownFields
      markdown="Hello"
      onChange={onChange}
      warnings={[]}
      errors={[]}
      aiPrompt="The prompt text."
      words={WORDS}
      {...props}
    />,
  );
  return { onChange };
}

describe("LegalMarkdownFields (ADR-240)", () => {
  it("has one labelled box with its hint, and the list of what the page understands", () => {
    fields();
    const box = screen.getByRole("textbox", { name: "Page text (Markdown)" });
    expect(box).toHaveValue("Hello");
    expect(box).toHaveAccessibleDescription("Use ## for each heading.");
    expect(screen.getByText("A ## line is a heading.")).toBeInTheDocument();
  });

  it("hands every change of the text to the page", async () => {
    const { onChange } = fields({ markdown: "" });
    await userEvent.type(screen.getByRole("textbox"), "a");
    expect(onChange).toHaveBeenCalledWith("a");
  });

  it("lists the problems in an alert that is read at once, and the changes politely", () => {
    fields({ errors: ["Write a summary."], warnings: ["A quote was made a paragraph."] });
    const problems = screen.getByRole("alert");
    expect(problems).toHaveTextContent("Fix these before you save");
    expect(problems).toHaveTextContent("Write a summary.");
    expect(screen.getByText("A quote was made a paragraph.")).toBeInTheDocument();
    expect(screen.getByText("Changes made")).toBeInTheDocument();
  });

  it("says nothing of problems or changes when there are none", () => {
    fields();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByText("Changes made")).toBeNull();
  });

  it("ties a message from the server to the box", () => {
    fields({ problem: "Section 2: This field is required." });
    expect(
      screen.getByRole("textbox", { name: "Page text (Markdown)" }),
    ).toHaveAccessibleDescription(/Section 2: This field is required\./);
    expect(screen.getByRole("textbox", { name: "Page text (Markdown)" })).toBeInvalid();
  });

  it("switches the box off while saving", () => {
    fields({ disabled: true });
    expect(screen.getByRole("textbox", { name: "Page text (Markdown)" })).toBeDisabled();
  });

  it("says the counts for a screen reader", () => {
    fields();
    expect(screen.getByText("1 change and 1 problem in the text.")).toBeInTheDocument();
  });

  it("copies the prompt and says so", async () => {
    const user = userEvent.setup();
    fields();
    await user.click(screen.getByRole("button", { name: "Copy the AI prompt" }));
    expect(await screen.findByText("Prompt copied.")).toBeInTheDocument();
    expect(await navigator.clipboard.readText()).toBe("The prompt text.");
  });

  it("says when the prompt could not be copied", async () => {
    const user = userEvent.setup();
    fields();
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValueOnce(new Error("no"));
    await user.click(screen.getByRole("button", { name: "Copy the AI prompt" }));
    expect(await screen.findByText("Could not copy.")).toBeInTheDocument();
  });
});

describe("LegalMarkdownPreview (ADR-240)", () => {
  it("says there is nothing to show when it has no page", () => {
    render(<LegalMarkdownPreview document={null} emptyText="Nothing yet." />);
    expect(screen.getByText("Nothing yet.")).toBeInTheDocument();
  });

  it("draws the summary and each section numbered, with a paragraph, a list and a table", () => {
    render(
      <LegalMarkdownPreview
        emptyText="Nothing yet."
        document={{
          summary: "The summary.",
          sections: [
            {
              id: "who-we-are",
              heading: "Who we are",
              blocks: [
                { type: "paragraph", text: "We help." },
                { type: "list", items: ["One", "Two"] },
                {
                  type: "table",
                  caption: "What we keep",
                  head: ["What", "Why"],
                  rows: [["Phone", "Sign in"]],
                },
              ],
            },
          ],
        }}
      />,
    );
    expect(screen.getByText("The summary.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 3, name: "1. Who we are" })).toBeInTheDocument();
    expect(screen.getAllByRole("listitem").map((item) => item.textContent)).toEqual(["One", "Two"]);
    expect(screen.getByRole("table", { name: "What we keep" })).toBeInTheDocument();
    expect(screen.getByRole("rowheader", { name: "Phone" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Why" })).toBeInTheDocument();
  });
});
