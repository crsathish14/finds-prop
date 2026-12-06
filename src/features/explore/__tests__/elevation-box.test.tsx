// @vitest-environment jsdom
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactElement } from "react";
import { TooltipProvider } from "@/components/ui/tooltip";
import { describe, expect, it, vi } from "vitest";
import messages from "@/i18n/messages/en.json";
import { renderWithMessages } from "../../../../tests/render-intl";
import type { ActionResult } from "@/types/action";
import type { ElevationOutcome, ProjectElevationState } from "../elevation/admin";
import { SAMPLE_ELEVATION } from "../elevation/sample";

// The real actions are server code; the box is given its own in every test.
vi.mock("../actions", () => ({
  saveProjectElevation: vi.fn(),
  undoProjectElevation: vi.fn(),
  removeProjectElevation: vi.fn(),
}));
// The preview draws with WebGL; here it only says what it was given.
vi.mock("../elevation-preview.client", () => ({
  ElevationPreview: ({ label, floorCount }: { label: string; floorCount: number | null }) => (
    <p>
      {label} at G + {String(floorCount)}
    </p>
  ),
}));

const { ProjectElevationBox } = await import("../elevation-box.client");

const WORDS = messages.admin.projectElevation;
const PROJECT = "00000000-0000-4000-8000-000000000001";
const SAMPLE_TEXT = JSON.stringify(SAMPLE_ELEVATION, null, 2);

function stateOf(overrides: Partial<ProjectElevationState> = {}): ProjectElevationState {
  return {
    projectId: PROJECT,
    slug: "sample-stilt-homes",
    name: "Stilt Homes",
    propertyType: "apartment",
    towerCount: 1,
    floorCount: 3,
    elevation: null,
    previous: null,
    ...overrides,
  };
}

type Answer = ActionResult<ElevationOutcome>;

function setUp(initial: ProjectElevationState, answer?: Answer) {
  const reply = vi.fn(
    async () => answer ?? { ok: true as const, data: { outcome: "done" as const, state: initial } },
  );
  const actions = { save: vi.fn(reply), undo: vi.fn(reply), remove: vi.fn(reply) };
  renderWithMessages(<ProjectElevationBox initial={initial} actions={actions} />);
  return actions;
}

/** The box inside the app providers, so a re-render with new props keeps it mounted, as a page render does. */
function withProviders(ui: ReactElement) {
  return (
    <NextIntlClientProvider locale="en" messages={messages}>
      <TooltipProvider>{ui}</TooltipProvider>
    </NextIntlClientProvider>
  );
}

function textBox() {
  return screen.getByRole("textbox", { name: WORDS.label });
}

async function press(name: string) {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name }));
  });
}

describe("ProjectElevationBox (ADR-237, plan PR 3)", () => {
  it("opens with the saved description, indented, and says the 3D view draws it", () => {
    setUp(stateOf({ elevation: SAMPLE_ELEVATION }));
    expect(textBox()).toHaveValue(SAMPLE_TEXT);
    expect(screen.getByText(WORDS.status.own)).toBeInTheDocument();
  });

  it("opens empty, saying the 3D view draws a guessed tower, with no Undo or Remove", () => {
    setUp(stateOf());
    expect(textBox()).toHaveValue("");
    expect(screen.getByText(WORDS.status.guessed)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: WORDS.undo })).toBeNull();
    expect(screen.queryByRole("button", { name: WORDS.remove })).toBeNull();
  });

  it("Check says Looks good for a good description, without sending anything", async () => {
    const actions = setUp(stateOf());
    fireEvent.change(textBox(), { target: { value: SAMPLE_TEXT } });
    await press(WORDS.check);
    expect(screen.getByText(WORDS.looksGood)).toBeInTheDocument();
    expect(actions.save).not.toHaveBeenCalled();
  });

  it("Check lists the rules' problems in plain words", async () => {
    setUp(stateOf());
    const misspelt = SAMPLE_TEXT.replace('"balcony-frame"', '"balconi-frame"');
    fireEvent.change(textBox(), { target: { value: misspelt } });
    await press(WORDS.check);
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("1 problem to fix");
    expect(alert).toHaveTextContent("Side 1, bay 2: unknown part “balconi-frame”");
  });

  it("Check uses the project's G + N: a floor above the building is a problem", async () => {
    setUp(stateOf({ floorCount: 1 }));
    fireEvent.change(textBox(), { target: { value: SAMPLE_TEXT } });
    await press(WORDS.check);
    expect(screen.getByRole("alert")).toHaveTextContent("above the building's top floor (G + 1)");
  });

  it("Check on an empty box asks for a description", async () => {
    setUp(stateOf());
    await press(WORDS.check);
    expect(screen.getByRole("alert")).toHaveTextContent(WORDS.empty);
  });

  it("Save sends the pasted text and shows the saved state, with Undo and Remove", async () => {
    const saved = stateOf({ elevation: SAMPLE_ELEVATION, previous: { version: 1 } });
    const actions = setUp(stateOf(), { ok: true, data: { outcome: "done", state: saved } });
    fireEvent.change(textBox(), { target: { value: SAMPLE_TEXT } });
    await press(WORDS.save);
    expect(actions.save).toHaveBeenCalledWith({ projectId: PROJECT, description: SAMPLE_TEXT });
    expect(screen.getByRole("status")).toHaveTextContent(WORDS.done.saved);
    expect(screen.getByText(WORDS.status.own)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: WORDS.undo })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: WORDS.remove })).toBeInTheDocument();
  });

  it("Save shows the server's problems when the rules refuse it", async () => {
    setUp(stateOf(), {
      ok: true,
      data: { outcome: "problems", problems: ["Side 1: the bays are too long."] },
    });
    fireEvent.change(textBox(), { target: { value: "{}" } });
    await press(WORDS.save);
    expect(screen.getByRole("alert")).toHaveTextContent("Side 1: the bays are too long.");
  });

  it("with G + N blank, says to fill in the floors first and Save is off", () => {
    const actions = setUp(stateOf({ floorCount: null }));
    expect(screen.getByText(WORDS.floorsMissing)).toBeInTheDocument();
    const save = screen.getByRole("button", { name: WORDS.save });
    expect(save).toBeDisabled();
    fireEvent.click(save);
    expect(actions.save).not.toHaveBeenCalled();
  });

  it("explains a refusal from the server: no G + N, the wrong kind", async () => {
    setUp(stateOf(), { ok: true, data: { outcome: "refused", reason: "wrong_kind" } });
    fireEvent.change(textBox(), { target: { value: SAMPLE_TEXT } });
    await press(WORDS.save);
    expect(screen.getByText(WORDS.refused.wrongKind)).toBeInTheDocument();
  });

  it("shows the error words when an action fails", async () => {
    setUp(stateOf(), { ok: false, code: "FORBIDDEN" });
    fireEvent.change(textBox(), { target: { value: SAMPLE_TEXT } });
    await press(WORDS.save);
    expect(screen.getByRole("alert")).toHaveTextContent(messages.errors.FORBIDDEN);
  });

  it("Undo brings the earlier description back into the box", async () => {
    const before = stateOf({ elevation: { version: 1 }, previous: SAMPLE_ELEVATION });
    const after = stateOf({ elevation: SAMPLE_ELEVATION, previous: { version: 1 } });
    const actions = setUp(before, { ok: true, data: { outcome: "done", state: after } });
    await press(WORDS.undo);
    expect(actions.undo).toHaveBeenCalledWith({ projectId: PROJECT });
    expect(textBox()).toHaveValue(SAMPLE_TEXT);
    expect(screen.getByRole("status")).toHaveTextContent(WORDS.done.undone);
  });

  it("Remove asks first, then empties the box and keeps Undo", async () => {
    const before = stateOf({ elevation: SAMPLE_ELEVATION });
    const after = stateOf({ elevation: null, previous: SAMPLE_ELEVATION });
    const actions = setUp(before, { ok: true, data: { outcome: "done", state: after } });
    fireEvent.click(screen.getByRole("button", { name: WORDS.remove }));
    const dialog = screen.getByRole("alertdialog", { name: WORDS.removeDialog.title });
    expect(actions.remove).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.click(within(dialog).getByRole("button", { name: WORDS.removeDialog.confirm }));
    });
    expect(actions.remove).toHaveBeenCalledWith({ projectId: PROJECT });
    expect(textBox()).toHaveValue("");
    expect(screen.getByText(WORDS.done.removed)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: WORDS.undo })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: WORDS.remove })).toBeNull();
  });

  it("loads the 3D preview only when opened, drawing the saved description at the project's G + N", async () => {
    setUp(stateOf({ elevation: SAMPLE_ELEVATION }));
    expect(screen.queryByText(/A 3D preview of the building of Stilt Homes/)).toBeNull();
    await press(WORDS.preview.show);
    expect(
      await screen.findByText("A 3D preview of the building of Stilt Homes at G + 3"),
    ).toBeInTheDocument();
    await press(WORDS.preview.hide);
    expect(screen.queryByText(/A 3D preview of the building/)).toBeNull();
  });

  it("follows a new G + N from the page (the project form saved), keeping the pasted text", async () => {
    const before = stateOf({ floorCount: null });
    const actions = { save: vi.fn(), undo: vi.fn(), remove: vi.fn() };
    const { rerender } = render(
      withProviders(<ProjectElevationBox initial={before} actions={actions} />),
    );
    fireEvent.change(textBox(), { target: { value: SAMPLE_TEXT } });
    await press(WORDS.check);
    expect(screen.getByText(WORDS.floorsMissing)).toBeInTheDocument();
    await press(WORDS.preview.show);
    expect(
      await screen.findByText("A 3D preview of the building of Stilt Homes at G + null"),
    ).toBeInTheDocument();

    rerender(
      withProviders(<ProjectElevationBox initial={stateOf({ floorCount: 3 })} actions={actions} />),
    );
    expect(screen.queryByText(WORDS.floorsMissing)).toBeNull();
    expect(textBox()).toHaveValue(SAMPLE_TEXT);
    expect(screen.getByRole("button", { name: WORDS.save })).toBeEnabled();
    expect(
      await screen.findByText("A 3D preview of the building of Stilt Homes at G + 3"),
    ).toBeInTheDocument();
    await press(WORDS.check);
    expect(screen.getByText(WORDS.looksGood)).toBeInTheDocument();
  });

  it("takes a new saved description from the page when the box has no unsaved text", () => {
    const actions = { save: vi.fn(), undo: vi.fn(), remove: vi.fn() };
    const { rerender } = render(
      withProviders(<ProjectElevationBox initial={stateOf()} actions={actions} />),
    );
    expect(textBox()).toHaveValue("");
    rerender(
      withProviders(
        <ProjectElevationBox
          initial={stateOf({ elevation: SAMPLE_ELEVATION })}
          actions={actions}
        />,
      ),
    );
    expect(textBox()).toHaveValue(SAMPLE_TEXT);
    expect(screen.getByText(WORDS.status.own)).toBeInTheDocument();
  });

  it("asks for a checked description before it can draw a preview", async () => {
    setUp(stateOf());
    await press(WORDS.preview.show);
    expect(screen.getByText(WORDS.preview.empty)).toBeInTheDocument();
  });
});
