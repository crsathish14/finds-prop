// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderWithMessages } from "../../../../tests/render-intl";
import { MyFeedbackList } from "../my-feedback-list";
import { toMyFeedbackViews } from "../view";

const FIRST = "00000000-0000-4000-b000-000000000001";
const SECOND = "00000000-0000-4000-b000-000000000002";

describe("UT-feedback-mine: the builder's own messages", () => {
  it("maps the rows and keeps an empty review date as not reviewed", () => {
    expect(
      toMyFeedbackViews([
        {
          id: FIRST,
          message: "Hi",
          created_at: "2026-12-01T10:00:00Z",
          reviewed_at: null,
        },
      ]),
    ).toEqual([{ id: FIRST, message: "Hi", createdAt: "2026-12-01T10:00:00Z", reviewedAt: null }]);
  });

  it("shows each message with Sent or Reviewed and the day it was reviewed", () => {
    renderWithMessages(
      <MyFeedbackList
        items={[
          {
            id: FIRST,
            message: "Please add a filter.\nThanks",
            createdAt: "2026-12-02T09:30:00Z",
            reviewedAt: "2026-12-03T06:00:00Z",
          },
          {
            id: SECOND,
            message: "The unit table is slow to load.",
            createdAt: "2026-12-01T09:30:00Z",
            reviewedAt: null,
          },
        ]}
      />,
    );
    expect(screen.getByRole("heading", { name: "Your messages" })).toBeInTheDocument();
    const [reviewed, sent] = screen.getAllByRole("listitem");
    if (!reviewed || !sent) throw new Error("two messages expected");
    expect(within(reviewed).getByText("Reviewed")).toBeInTheDocument();
    expect(within(reviewed).getByText(/Please add a filter\./)).toBeInTheDocument();
    expect(
      within(reviewed).getByText("Reviewed by the findsprop team on 3 Dec 2026"),
    ).toBeInTheDocument();
    expect(within(sent).getByText("Sent")).toBeInTheDocument();
    expect(within(sent).getByText(/^Sent on 1 Dec 2026/)).toBeInTheDocument();
    expect(within(sent).queryByText(/Reviewed by/)).not.toBeInTheDocument();
  });

  it("says when nothing was sent yet and when the list could not be read", () => {
    const { unmount } = renderWithMessages(<MyFeedbackList items={[]} />);
    expect(screen.getByText("You have not sent any feedback yet.")).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
    unmount();
    renderWithMessages(<MyFeedbackList items={null} />);
    expect(
      screen.getByText("Your messages could not be loaded. Refresh the page to try again."),
    ).toBeInTheDocument();
  });
});
