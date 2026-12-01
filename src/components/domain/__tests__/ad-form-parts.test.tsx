// @vitest-environment jsdom
import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderWithMessages } from "../../../../tests/render-intl";
import { AdFormLinkForm, type AdFormLinkValues, type AdFormLinkWords } from "../ad-form-link-form";
import { AdFormsTable, type AdFormsRow } from "../ad-forms-table";

const WORDS: AdFormLinkWords = {
  platform: "Platform",
  formId: "Form ID",
  formIdHint: "The number of the lead form.",
  project: "Project",
  chooseProject: "Choose a project",
  label: "Name",
  labelHint: "Only admins see it.",
  optional: "(optional)",
  active: "Link is on",
  activeHint: "When off, new leads arrive with no project.",
  platformOptions: [
    { value: "meta", label: "Meta" },
    { value: "google", label: "Google" },
  ],
  projectOptions: [{ value: "p1", label: "Kadal Vista" }],
};

const VALUES: AdFormLinkValues = {
  platform: "google",
  formId: "40000000001",
  projectId: "p1",
  label: "",
  active: true,
};

function form(extra: Partial<Parameters<typeof AdFormLinkForm>[0]> = {}) {
  const onChange = vi.fn();
  const onSubmit = vi.fn();
  renderWithMessages(
    <AdFormLinkForm
      id="form"
      values={VALUES}
      onChange={onChange}
      onSubmit={onSubmit}
      words={WORDS}
      {...extra}
    />,
  );
  return { onChange, onSubmit };
}

describe("UT-ad-form-link-form: the Link a form fields (ADR-229)", () => {
  it("labels every box, ties the hints and sends the typed values up", () => {
    const { onChange, onSubmit } = form();
    expect(screen.getByLabelText(/Platform/)).toHaveValue("google");
    const formId = screen.getByLabelText(/Form ID/);
    expect(formId).toHaveValue("40000000001");
    expect(formId).toHaveAccessibleDescription("The number of the lead form.");
    fireEvent.change(formId, { target: { value: "123" } });
    expect(onChange).toHaveBeenCalledWith("formId", "123");
    // The drawn select changes through its hidden native box in tests; the project is the second one.
    const project = formId.closest("form")?.querySelectorAll("select")[1];
    expect(project).toBeDefined();
    fireEvent.change(project as HTMLSelectElement, { target: { value: "" } });
    expect(onChange).toHaveBeenCalledWith("projectId", "");
    fireEvent.click(screen.getByRole("switch", { name: "Link is on" }));
    expect(onChange).toHaveBeenCalledWith("active", false);
    fireEvent.submit(formId.closest("form") as HTMLFormElement);
    expect(onSubmit).toHaveBeenCalledOnce();
  });

  it("shows an error next to its box and turns every box off while sending", () => {
    form({ errors: { formId: "This form is already linked to a project." }, disabled: true });
    const formId = screen.getByLabelText(/Form ID/);
    expect(formId).toHaveAccessibleDescription(
      expect.stringContaining("This form is already linked to a project."),
    );
    expect(formId).toBeDisabled();
    expect(screen.getByRole("switch", { name: "Link is on" })).toBeDisabled();
  });
});

const ROW: AdFormsRow = {
  id: "1",
  platform: "Meta",
  formId: "1234567890123456",
  label: "Cauvery Nest – Dec Meta",
  project: "Cauvery Nest",
  status: "On",
  edit: { label: "Edit", onClick: vi.fn() },
  remove: { label: "Remove", onClick: vi.fn() },
  actionsFor: "Cauvery Nest – Dec Meta",
};

describe("UT-ad-forms-table: the linked forms (ADR-229)", () => {
  it("shows each link with its name, form id, project and state, and names the form on each button", () => {
    const edit = vi.fn();
    const remove = vi.fn();
    renderWithMessages(
      <AdFormsTable
        caption="Linked ad forms"
        columns={{
          platform: "Platform",
          form: "Form",
          project: "Project",
          status: "Status",
          actions: "Actions",
        }}
        rows={[
          {
            ...ROW,
            edit: { label: "Edit", onClick: edit },
            remove: { label: "Remove", onClick: remove },
          },
          { ...ROW, id: "2", label: null, formId: "40000000001", actionsFor: "40000000001" },
        ]}
        countText="2 linked forms"
      />,
    );
    const table = screen.getByRole("table", { name: "Linked ad forms" });
    expect(within(table).getAllByText("Cauvery Nest – Dec Meta").length).toBeGreaterThan(0);
    expect(within(table).getAllByText("40000000001").length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: "Edit Cauvery Nest – Dec Meta" }));
    fireEvent.click(screen.getByRole("button", { name: "Remove Cauvery Nest – Dec Meta" }));
    expect(edit).toHaveBeenCalledOnce();
    expect(remove).toHaveBeenCalledOnce();
    expect(screen.getByRole("button", { name: "Remove 40000000001" })).toBeInTheDocument();
    expect(screen.getByText("2 linked forms")).toBeInTheDocument();
  });
});
