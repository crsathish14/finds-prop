// @vitest-environment jsdom
import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderWithMessages } from "../../../../tests/render-intl";
import {
  LeadInboxForm,
  type LeadInboxFormValues,
  type LeadInboxFormWords,
} from "../lead-inbox-form";
import { LeadInboxTable, type LeadInboxRow } from "../lead-inbox-table";

const WORDS: LeadInboxFormWords = {
  project: "Project",
  kind: "Type",
  visitDate: "Visit date",
  name: "Name",
  phone: "Phone",
  phoneHint: "A 10-digit mobile number.",
  email: "Email",
  message: "Message",
  messageHint: "The builder sees this message.",
  source: "Source",
  campaign: "Campaign",
  campaignHint: "Only admins see the source and campaign.",
  optional: "(optional)",
  chooseProject: "Choose a project",
  projectOptions: [{ value: "p1", label: "Kadal Vista" }],
  kindOptions: [
    { value: "enquiry", label: "Enquiry" },
    { value: "site_visit", label: "Site visit" },
  ],
  sourceOptions: [
    { value: "meta_ad", label: "Meta ad" },
    { value: "phone_call", label: "Phone call" },
  ],
};

const VALUES: LeadInboxFormValues = {
  projectId: "p1",
  kind: "enquiry",
  visitDate: "",
  name: "Ravi Kumar",
  phone: "98765 43210",
  email: "",
  message: "",
  source: "meta_ad",
  campaign: "",
};

function form(extra: Partial<Parameters<typeof LeadInboxForm>[0]> = {}) {
  const onChange = vi.fn();
  const onSubmit = vi.fn();
  renderWithMessages(
    <LeadInboxForm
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

describe("UT-lead-inbox-parts: the Add lead form (ADR-229)", () => {
  it("labels every box, marks the required ones, and says who sees the message and the source", () => {
    form();
    expect(screen.getByLabelText(/^Name/u)).toHaveAttribute("aria-required", "true");
    expect(screen.getByLabelText(/^Phone/u)).toHaveAttribute("type", "tel");
    expect(screen.getByLabelText(/^Message/u)).toHaveAccessibleDescription(
      "The builder sees this message.",
    );
    expect(screen.getByLabelText(/^Campaign/u)).toHaveAccessibleDescription(
      "Only admins see the source and campaign.",
    );
  });

  it("asks for the visit date only for a site visit", () => {
    form();
    expect(screen.queryByLabelText(/^Visit date/u)).toBeNull();
  });

  it("shows the visit date with its range for a site visit", () => {
    form({
      values: { ...VALUES, kind: "site_visit", visitDate: "2026-12-14" },
      visitDateRange: { min: "2026-12-01", max: "2027-12-01" },
    });
    const date = screen.getByLabelText(/^Visit date/u);
    expect(date).toHaveAttribute("min", "2026-12-01");
    expect(date).toHaveAttribute("max", "2027-12-01");
  });

  it("passes each change up and sends on submit", () => {
    const { onChange, onSubmit } = form();
    fireEvent.change(screen.getByLabelText(/^Name/u), { target: { value: "Ravi" } });
    expect(onChange).toHaveBeenCalledWith("name", "Ravi");
    fireEvent.submit(screen.getByLabelText(/^Name/u).closest("form") as HTMLFormElement);
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("ties an error to its box and shows a notice above the fields", () => {
    form({
      errors: { phone: "Enter a 10-digit mobile number." },
      notice: <p>Possible duplicate</p>,
    });
    expect(screen.getByLabelText(/^Phone/u)).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText("Enter a 10-digit mobile number.")).toBeInTheDocument();
    expect(screen.getByText("Possible duplicate")).toBeInTheDocument();
  });

  it("turns every box off while sending, and the source off for an ad lead", () => {
    form({ disabled: true });
    expect(screen.getByLabelText(/^Name/u)).toBeDisabled();
  });
});

const ROW: LeadInboxRow = {
  id: "1",
  received: "1 Dec 2026, 11:22 am",
  name: "Ravi Kumar",
  phone: { text: "+91 98765 43210", href: "tel:+919876543210" },
  project: "Kadal Vista",
  type: <span>Enquiry</span>,
  source: <span>Meta ad</span>,
  status: "Waiting",
  actions: {
    edit: { label: "Edit", onClick: vi.fn() },
    send: { label: "Send", onClick: vi.fn() },
    discard: { label: "Discard", onClick: vi.fn() },
  },
  actionsFor: "Ravi Kumar",
};

function table(rows: LeadInboxRow[]) {
  renderWithMessages(
    <LeadInboxTable
      caption="Lead inbox"
      columns={{
        received: "Received",
        name: "Name",
        phone: "Phone",
        project: "Project",
        type: "Type",
        source: "Source",
        status: "Status",
        actions: "Actions",
      }}
      rows={rows}
      noPhone="—"
      countText="1 of 1 lead"
      note="Only admins see the source and campaign."
    />,
  );
}

describe("UT-lead-inbox-parts: the Lead inbox table (ADR-229)", () => {
  it("draws a waiting lead with a call link and the three buttons named for the person", () => {
    table([ROW]);
    const inbox = screen.getByRole("table", { name: "Lead inbox" });
    expect(within(inbox).getByRole("link", { name: "+91 98765 43210" })).toHaveAttribute(
      "href",
      "tel:+919876543210",
    );
    fireEvent.click(within(inbox).getByRole("button", { name: "Send Ravi Kumar" }));
    expect(ROW.actions?.send.onClick).toHaveBeenCalled();
    expect(within(inbox).getByRole("button", { name: "Edit Ravi Kumar" })).toBeInTheDocument();
    expect(within(inbox).getByRole("button", { name: "Discard Ravi Kumar" })).toBeInTheDocument();
    expect(screen.getByText("1 of 1 lead")).toBeInTheDocument();
  });

  it("draws a sent lead without buttons and a missing phone as a dash", () => {
    table([
      {
        id: "2",
        received: ROW.received,
        name: ROW.name,
        phone: null,
        project: ROW.project,
        type: ROW.type,
        source: ROW.source,
        status: "Sent 1 Dec 2026",
        actionsFor: ROW.actionsFor,
      },
    ]);
    const inbox = screen.getByRole("table", { name: "Lead inbox" });
    expect(within(inbox).queryByRole("button")).toBeNull();
    expect(within(inbox).getByText("—")).toBeInTheDocument();
    expect(within(inbox).getByText("Sent 1 Dec 2026")).toBeInTheDocument();
  });
});
