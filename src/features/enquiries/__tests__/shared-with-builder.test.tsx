// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderWithMessages } from "../../../../tests/render-intl";

vi.mock("server-only", () => ({}));
vi.mock("@/features/auth", () => ({ getAccountSummary: vi.fn() }));
vi.mock("@/server/supabase/server", () => ({ createServerSupabase: vi.fn() }));
const { toSharedWithBuilder } = await import("../queries");
const { SharedList } = await import("../enquiry-list");

// UT-my-enquiries-shared (ADR-226): the line in My enquiries after the admin shared the customer.

describe("UT-my-enquiries-shared", () => {
  it("reads the shares, leaving out a row it cannot read", () => {
    expect(
      toSharedWithBuilder([
        {
          id: "s1",
          target_kind: "project",
          target_key: "kadal-vista",
          target_slug: "kadal-vista",
          target_name: "Kadal Vista",
          live: true,
          created_at: "2026-11-30T06:00:00Z",
        },
        { id: "s2", target_kind: "ghost" },
      ]),
    ).toEqual([{ id: "s1", homeName: "Kadal Vista", sharedAt: "2026-11-30T06:00:00Z" }]);
  });

  it("says the details were shared with the builder of the home, and when", () => {
    renderWithMessages(
      <SharedList
        shares={[{ id: "s1", homeName: "Kadal Vista", sharedAt: "2026-11-30T06:00:00Z" }]}
      />,
    );
    expect(
      screen.getByText("Your details were shared with the builder of Kadal Vista on 30 Nov 2026."),
    ).toBeVisible();
  });
});
