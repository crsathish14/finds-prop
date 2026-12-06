// @vitest-environment jsdom
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ComponentProps } from "react";
import { describe, expect, it, vi } from "vitest";
import { ElevationBox, type ElevationBoxWords } from "../elevation-box";

const WORDS: ElevationBoxWords = {
  title: "3D building",
  description: "What the box is for.",
  label: "Building description",
  hint: "JSON text.",
  status: "The 3D view draws a guessed tower.",
  check: "Check",
  looksGood: "Looks good",
  looksGoodText: "Every rule is met.",
  problemsTitle: "2 problems to fix",
  floorsMissing: "Fill in the floors first.",
  showPreview: "Show 3D preview",
  hidePreview: "Hide 3D preview",
  save: "Save",
  saving: "Saving",
  undo: "Undo",
  undoing: "Undoing",
  remove: "Remove",
  removing: "Removing",
  removeTitle: "Remove this building?",
  removeText: "Undo brings it back.",
  removeConfirm: "Yes, remove",
  cancel: "Cancel",
  note: "Visitors see it on their next load.",
};

type Props = ComponentProps<typeof ElevationBox>;

function box(props: Partial<Props> = {}) {
  const handlers = {
    onChange: vi.fn(),
    onCheck: vi.fn(),
    onSave: vi.fn(),
    onUndo: vi.fn(),
    onRemove: vi.fn(),
    onTogglePreview: vi.fn(),
  };
  render(
    <ElevationBox
      words={WORDS}
      value='{"version":1}'
      check={null}
      message={null}
      floorsMissing={false}
      hasCurrent={false}
      hasPrevious={false}
      busy={null}
      previewOpen={false}
      preview={<p>The preview</p>}
      {...handlers}
      {...props}
    />,
  );
  return handlers;
}

describe("ElevationBox (ADR-237, plan PR 3)", () => {
  it("is a labelled section with the text box, Check, the preview button, Save and the note", () => {
    const { onChange, onCheck, onSave } = box();
    expect(screen.getByRole("region", { name: "3D building" })).toBeInTheDocument();
    const text = screen.getByRole("textbox", { name: "Building description" });
    expect(text).toHaveValue('{"version":1}');
    fireEvent.change(text, { target: { value: "{}" } });
    expect(onChange).toHaveBeenCalledWith("{}");
    fireEvent.click(screen.getByRole("button", { name: "Check" }));
    expect(onCheck).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Visitors see it on their next load.")).toBeInTheDocument();
    expect(screen.getByText("The 3D view draws a guessed tower.")).toBeInTheDocument();
  });

  it("shows Looks good after a good check", () => {
    box({ check: { ok: true } });
    expect(screen.getByRole("status")).toHaveTextContent("Looks good");
    expect(screen.getByText("Every rule is met.")).toBeInTheDocument();
  });

  it("lists every problem after a failed check and marks the text box", () => {
    box({ check: { ok: false, problems: ["Side 1: first.", "Side 2: second."] } });
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("2 problems to fix");
    const items = within(alert).getAllByRole("listitem");
    expect(items.map((item) => item.textContent)).toEqual(["Side 1: first.", "Side 2: second."]);
    expect(screen.getByRole("textbox")).toHaveAttribute("aria-invalid", "true");
  });

  it("says to fill in the floors first and turns Save off when G + N is blank", () => {
    const { onSave } = box({ floorsMissing: true });
    expect(screen.getByText("Fill in the floors first.")).toBeInTheDocument();
    const save = screen.getByRole("button", { name: "Save" });
    expect(save).toBeDisabled();
    fireEvent.click(save);
    expect(onSave).not.toHaveBeenCalled();
  });

  it("shows Undo only when there is an earlier description, and Remove only when one is saved", () => {
    box();
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Remove" })).toBeNull();
  });

  it("calls Undo when there is an earlier description", () => {
    const { onUndo } = box({ hasPrevious: true });
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(onUndo).toHaveBeenCalledTimes(1);
  });

  it("asks before removing, and removes only on yes", () => {
    const { onRemove } = box({ hasCurrent: true });
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    const dialog = screen.getByRole("alertdialog", { name: "Remove this building?" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(onRemove).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    fireEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", { name: "Yes, remove" }),
    );
    expect(onRemove).toHaveBeenCalledTimes(1);
  });

  it("shows the preview only when it is open, and says which way the button goes", () => {
    const { onTogglePreview } = box();
    expect(screen.queryByText("The preview")).toBeNull();
    const open = screen.getByRole("button", { name: "Show 3D preview" });
    expect(open).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(open);
    expect(onTogglePreview).toHaveBeenCalledTimes(1);
  });

  it("draws the preview when open", () => {
    box({ previewOpen: true });
    expect(screen.getByText("The preview")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Hide 3D preview" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  });

  it("shows the message after a change", () => {
    box({ message: { tone: "success", text: "Saved." } });
    expect(screen.getByRole("status")).toHaveTextContent("Saved.");
  });

  it("while saving, the busy button says so and the text box and other buttons are off", () => {
    box({ busy: "save", hasCurrent: true, hasPrevious: true });
    expect(screen.getByRole("button", { name: "Saving" })).toBeInTheDocument();
    expect(screen.getByRole("textbox")).toBeDisabled();
    for (const name of ["Check", "Undo", "Remove"])
      expect(screen.getByRole("button", { name })).toBeDisabled();
  });
});
