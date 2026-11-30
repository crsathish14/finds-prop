// @vitest-environment jsdom
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { BuyerInterestList, type InterestRow } from "../buyer-interest-list";

// UT-buyer-interest-list (ADR-226): the admin's rows drawn from what they are given.

const row = (extra: Partial<InterestRow> = {}): InterestRow => ({
  id: "r1",
  customer: "Priya Raman",
  home: "Kadal Vista",
  points: "5 points",
  earned: "Compared it 2 · Saved it 3",
  tags: [{ label: "Opted in", tone: "success" }],
  week: "Shared this week: 0 of 3",
  send: { label: "Send to builder", disabled: false, onClick: vi.fn() },
  toggle: { label: "Dismiss", onClick: vi.fn() },
  ...extra,
});

describe("UT-buyer-interest-list", () => {
  it("draws a section for each builder with its rows, facts and buttons", () => {
    const send = vi.fn();
    render(
      <BuyerInterestList
        label="Interested customers"
        groups={[
          {
            id: "b1",
            title: "Kadal Homes",
            rows: [row({ send: { label: "Send to builder", disabled: false, onClick: send } })],
          },
          { id: "a1", title: "Meena Realty", tag: "Agent", rows: [row({ id: "r2" })] },
        ]}
      />,
    );
    const group = screen.getByRole("region", { name: "Kadal Homes" });
    expect(within(group).getByText("Priya Raman")).toBeVisible();
    expect(within(group).getByText("Compared it 2 · Saved it 3")).toBeVisible();
    fireEvent.click(within(group).getByRole("button", { name: "Send to builder" }));
    expect(send).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Agent")).toBeVisible();
  });

  it("says why Send is greyed, and opens the note form with a visible label", () => {
    const submit = vi.fn();
    render(
      <BuyerInterestList
        label="Interested customers"
        groups={[
          {
            id: "b1",
            title: "Kadal Homes",
            rows: [
              row({
                send: {
                  label: "Send to builder",
                  disabled: true,
                  reason: "Not opted in and no call back asked.",
                  onClick: vi.fn(),
                },
              }),
              row({
                id: "r2",
                note: {
                  label: "Note for the builder (optional)",
                  value: "",
                  onChange: vi.fn(),
                  submitLabel: "Send",
                  cancelLabel: "Cancel",
                  onSubmit: submit,
                  onCancel: vi.fn(),
                },
              }),
            ],
          },
        ]}
      />,
    );
    const greyed = screen.getByRole("button", { name: "Send to builder" });
    expect(greyed).toBeDisabled();
    expect(greyed).toHaveAccessibleDescription("Not opted in and no call back asked.");
    expect(screen.getByLabelText("Note for the builder (optional)")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(submit).toHaveBeenCalledTimes(1);
  });
});
