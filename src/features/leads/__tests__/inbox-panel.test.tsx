// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithMessages } from "../../../../tests/render-intl";
import en from "@/i18n/messages/en.json";
import type { InboxActions } from "../inbox-panel.client";
import type { InboxLeadView, InboxPage } from "../view";

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/lib/notify", () => ({ notify: toast }));

const { InboxPanel } = await import("../inbox-panel.client");

const words = en.admin.leads.inbox;
const PROJECT = "00000000-0000-4000-8000-000000000002";

const inboxLead = (id: string, extra: Partial<InboxLeadView> = {}): InboxLeadView => ({
  id,
  origin: "manual",
  source: "meta_ad",
  campaign: "Dec campaign",
  formId: null,
  projectId: PROJECT,
  projectName: "Kadal Vista",
  builderName: "Kadal Homes",
  kind: "enquiry",
  visitDate: null,
  name: `Person ${id}`,
  phone: "919876543210",
  email: null,
  message: null,
  state: "waiting",
  discardReason: null,
  createdAt: "2026-12-01T05:12:00+00:00",
  sentAt: null,
  ...extra,
});

function inboxActions(extra: Partial<InboxActions> = {}): InboxActions {
  return {
    save: vi.fn(async () => ({ ok: true as const, data: { inboxId: "new" } })),
    send: vi.fn(async (input) => ({ ok: true as const, data: { inboxId: input.id, leadId: "l" } })),
    discard: vi.fn(async (input) => ({ ok: true as const, data: { inboxId: input.id } })),
    duplicates: vi.fn(async () => ({ ok: true as const, data: { lastLeadAt: null, waiting: 0 } })),
    loadMore: vi.fn(async () => ({
      ok: true as const,
      data: { leads: [], total: 0, nextCursor: null },
    })),
    ...extra,
  };
}

function panel(
  page: Partial<InboxPage> = {},
  given = inboxActions(),
  state: InboxLeadView["state"] = "waiting",
) {
  renderWithMessages(
    <InboxPanel
      page={{ leads: [inboxLead("1")], total: 1, nextCursor: null, ...page }}
      state={state}
      projects={[{ id: PROJECT, name: "Kadal Vista" }]}
      visitDateRange={{ min: "2026-12-01", max: "2027-12-01" }}
      actions={given}
    />,
  );
  return given;
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("UT-lead-inbox-panel: the admin's Lead inbox tab (ADR-229)", () => {
  it("lists a waiting lead with its source and campaign, and Edit, Discard and Send", () => {
    panel();
    const table = screen.getByRole("table", { name: words.table.caption });
    // The name, and again as the hidden words after each button.
    expect(within(table).getAllByText("Person 1").length).toBeGreaterThan(0);
    expect(within(table).getByText(en.admin.leads.sources.metaAd)).toBeInTheDocument();
    expect(within(table).getByText("Dec campaign")).toBeInTheDocument();
    expect(within(table).getByRole("link", { name: "+91 98765 43210" })).toHaveAttribute(
      "href",
      "tel:+919876543210",
    );
    for (const name of [words.edit, words.discard, words.send]) {
      expect(
        within(table).getByRole("button", { name: new RegExp(`^${name}`) }),
      ).toBeInTheDocument();
    }
  });

  it("shows a sent lead with its date and no buttons", () => {
    panel(
      { leads: [inboxLead("2", { state: "sent", sentAt: "2026-12-01T06:00:00+00:00" })] },
      inboxActions(),
      "sent",
    );
    const table = screen.getByRole("table", { name: words.table.caption });
    expect(within(table).getByText(/^Sent /u)).toBeInTheDocument();
    expect(within(table).queryByRole("button")).toBeNull();
  });

  it("says what is empty for each state", () => {
    panel({ leads: [], total: 0 }, inboxActions(), "discarded");
    expect(screen.getByText(words.empty.discarded.title)).toBeInTheDocument();
  });

  it("asks which builder the lead goes to before sending, then sends and reads the page again", async () => {
    const given = panel();
    fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${words.send}`) }));
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText("Send this lead to Kadal Homes?")).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: words.sendDialog.confirm }));
    await waitFor(() => expect(given.send).toHaveBeenCalledWith({ id: "1" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(words.toast.sent));
    expect(router.refresh).toHaveBeenCalled();
  });

  it("opens the drawer for a lead with no project instead of sending it", async () => {
    const given = panel({
      leads: [inboxLead("3", { projectId: null, projectName: null, builderName: null })],
    });
    expect(screen.getByText(words.noProject)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${words.send}`) }));
    expect(toast.error).toHaveBeenCalledWith(words.toast.needsProject);
    expect(await screen.findByRole("dialog", { name: words.form.editTitle })).toBeInTheDocument();
    expect(given.send).not.toHaveBeenCalled();
  });

  it("discards with the chosen reason", async () => {
    const given = panel();
    fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${words.discard}`) }));
    const dialog = await screen.findByRole("alertdialog");
    fireEvent.click(within(dialog).getByRole("button", { name: words.discardDialog.confirm }));
    await waitFor(() => expect(given.discard).toHaveBeenCalledWith({ id: "1", reason: "spam" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(words.toast.discarded));
  });

  it("warns about a duplicate before saving a new lead, then saves on the second press", async () => {
    const given = panel(
      {},
      inboxActions({
        duplicates: vi.fn(async () => ({
          ok: true as const,
          data: { lastLeadAt: "2026-11-28T05:00:00+00:00", waiting: 1 },
        })),
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: words.add }));
    const drawer = await screen.findByRole("dialog", { name: words.form.addTitle });
    fireEvent.change(within(drawer).getByLabelText(new RegExp(`^${words.form.name}`)), {
      target: { value: "Ravi Kumar" },
    });
    fireEvent.change(within(drawer).getByLabelText(new RegExp(`^${words.form.phone}`)), {
      target: { value: "98765 43210" },
    });
    // Choosing the project goes through the drawn select's hidden native box in tests.
    const project = drawer.querySelector<HTMLSelectElement>("select");
    if (project) fireEvent.change(project, { target: { value: PROJECT } });
    fireEvent.click(within(drawer).getByRole("button", { name: words.form.save }));
    expect(await within(drawer).findByText(words.duplicate.title)).toBeInTheDocument();
    expect(given.save).not.toHaveBeenCalled();
    fireEvent.click(within(drawer).getByRole("button", { name: words.form.saveAnyway }));
    await waitFor(() => expect(given.save).toHaveBeenCalledTimes(1));
    expect(given.save).toHaveBeenCalledWith(
      expect.objectContaining({ name: "Ravi Kumar", phone: "98765 43210", source: "meta_ad" }),
    );
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(words.toast.saved));
  });

  it("puts the server's field errors on their boxes", async () => {
    const given = panel(
      {},
      inboxActions({
        save: vi.fn(async () => ({
          ok: false as const,
          code: "VALIDATION" as const,
          fieldErrors: { phone: [{ key: "validation.phoneInvalid" }] },
        })),
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: words.add }));
    const drawer = await screen.findByRole("dialog", { name: words.form.addTitle });
    fireEvent.click(within(drawer).getByRole("button", { name: words.form.save }));
    await waitFor(() => expect(given.save).toHaveBeenCalled());
    expect(await within(drawer).findByText(en.validation.phoneInvalid)).toBeInTheDocument();
  });

  it("shows which state is listed in the Show box", () => {
    panel();
    expect(screen.getByLabelText(words.show)).toHaveTextContent(words.states.waiting);
  });
});
