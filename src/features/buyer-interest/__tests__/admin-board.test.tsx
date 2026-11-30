// @vitest-environment jsdom
import { act, fireEvent, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithMessages } from "../../../../tests/render-intl";
import type { BuyerInterestDbRow } from "../schemas";

// UT-buyer-interest-admin-board (ADR-226): the admin's rows, groups, Send to builder and Dismiss.

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh }) }));
vi.mock("@/lib/notify", () => ({ notify: { success: vi.fn(), error: vi.fn() } }));

const { BuyerInterestBoard, sendBlockedBy } = await import("../admin-board.client");

const NOW = Date.parse("2026-11-30T10:00:00Z");

const row = (extra: Partial<BuyerInterestDbRow> = {}): BuyerInterestDbRow => ({
  user_id: "00000000-0000-4000-8000-0000000000c1",
  customer_name: "Priya Raman",
  target_kind: "project",
  target_key: "kadal-vista",
  target_name: "Kadal Vista",
  builder_id: "b1",
  builder_name: "Kadal Homes",
  builder_kind: "builder",
  points: 5,
  earned: { saved: 3, compare: 2 },
  opted_in: true,
  shared_this_week: 0,
  call_back_at: null,
  enquired_at: null,
  shared_at: null,
  closed_at: null,
  last_at: "2026-11-30T09:00:00Z",
  ...extra,
});

function open(rows: BuyerInterestDbRow[], tab: "open" | "closed" = "open") {
  const actions = {
    share: vi.fn(async () => ({ ok: true as const, data: { outcome: "shared" as const } })),
    close: vi.fn(async () => ({ ok: true as const, data: { closed: tab === "open" } })),
  };
  renderWithMessages(<BuyerInterestBoard tab={tab} rows={rows} actions={actions} now={NOW} />);
  return actions;
}

beforeEach(() => vi.clearAllMocks());

describe("UT-buyer-interest-admin-board", () => {
  it("says why Send to builder cannot be pressed", () => {
    expect(sendBlockedBy(row(), NOW)).toBeNull();
    expect(sendBlockedBy(row({ opted_in: false }), NOW)).toBe("noConsent");
    expect(
      sendBlockedBy(row({ opted_in: false, call_back_at: "2026-11-29T10:00:00Z" }), NOW),
    ).toBeNull();
    expect(sendBlockedBy(row({ enquired_at: "2026-11-20T10:00:00Z" }), NOW)).toBe("enquired");
    expect(sendBlockedBy(row({ enquired_at: "2026-10-01T10:00:00Z" }), NOW)).toBeNull();
    expect(sendBlockedBy(row({ shared_at: "2026-11-29T10:00:00Z" }), NOW)).toBe("shared");
    expect(sendBlockedBy(row({ shared_this_week: 3 }), NOW)).toBe("weekLimit");
  });

  it("groups by builder or agent, call backs first, with what earned the points", () => {
    open([
      row(),
      row({
        user_id: "00000000-0000-4000-8000-0000000000c2",
        customer_name: "Arun Kumar",
        target_kind: "home",
        target_key: "k3m9p2xw",
        target_name: "Sea view apartment",
        builder_id: "a1",
        builder_name: "Meena Realty",
        builder_kind: "agent",
        opted_in: false,
        call_back_at: "2026-11-30T08:00:00Z",
        earned: { details: 2, emi: 2, came_back: 2 },
        points: 6,
      }),
    ]);
    const headings = screen
      .getAllByRole("heading", { level: 2 })
      .map((heading) => heading.textContent);
    expect(headings).toEqual(["Meena Realty", "Kadal Homes"]);
    expect(screen.getByText("Agent")).toBeVisible();
    expect(screen.getByText("Asked for a call back on 30 Nov 2026")).toBeVisible();
    expect(
      screen.getByText("Asked about it 2 · Worked out EMI 2 · Came back another day 2"),
    ).toBeVisible();
    expect(screen.getByText("Compared it 2 · Saved it 3")).toBeVisible();
    expect(screen.getAllByText("Shared this week: 0 of 3")).toHaveLength(2);
  });

  it("greys out Send for a direct enquiry and keeps the row", () => {
    open([row({ enquired_at: "2026-11-25T08:00:00Z" })]);
    expect(screen.getByText("Enquired directly on 25 Nov 2026")).toBeVisible();
    const sendButton = screen.getByRole("button", { name: "Send to builder" });
    expect(sendButton).toBeDisabled();
    expect(sendButton).toHaveAccessibleDescription("Enquired directly in the last 30 days.");
  });

  it("sends with the optional note and reads the page again", async () => {
    const actions = open([row()]);
    fireEvent.click(screen.getByRole("button", { name: "Send to builder" }));
    fireEvent.change(screen.getByLabelText("Note for the builder (optional)"), {
      target: { value: "Wants a 3 BHK" },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Send" }));
    });
    expect(actions.share).toHaveBeenCalledWith({
      userId: "00000000-0000-4000-8000-0000000000c1",
      kind: "project",
      key: "kadal-vista",
      note: "Wants a 3 BHK",
    });
    expect(refresh).toHaveBeenCalled();
  });

  it("dismisses to Closed", async () => {
    const actions = open([row()]);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    });
    expect(actions.close).toHaveBeenCalledWith(expect.objectContaining({ closed: true }));
  });

  it("has no Send in the Closed tab, only Restore", () => {
    open([row({ closed_at: "2026-11-29T10:00:00Z" })], "closed");
    const list = screen.getByRole("group", { name: "Interested customers by builder or agent" });
    expect(within(list).queryByRole("button", { name: "Send to builder" })).toBeNull();
    expect(within(list).getByRole("button", { name: "Restore" })).toBeVisible();
  });

  it("shows the empty state when there is nobody", () => {
    open([]);
    expect(screen.getByText("No interested customers right now")).toBeVisible();
  });
});
