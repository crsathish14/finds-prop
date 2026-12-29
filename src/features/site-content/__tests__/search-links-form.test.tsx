// @vitest-environment jsdom
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithMessages } from "../../../../tests/render-intl";
import type { ActionResult } from "@/types/action";
import { SEARCH_LINK_PAGE_KEYS } from "../constants";
import type { SearchLinksFormValues } from "../search-links-form";

const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/lib/notify", () => ({ notify: toast }));

const { SearchLinksForm } = await import("../search-links-form.client");

const ok: ActionResult<unknown> = { ok: true, data: { key: "footer_search_links" } };
const START: SearchLinksFormValues = {
  pages: [...SEARCH_LINK_PAGE_KEYS],
  tabs: [
    {
      name: "Flats",
      groups: [{ heading: "By area", links: [{ label: "Adyar", href: "/resale-and-rent" }] }],
    },
  ],
};

beforeEach(() => vi.clearAllMocks());

const open = (initial = START, save = vi.fn().mockResolvedValue(ok)) => {
  renderWithMessages(<SearchLinksForm initial={initial} save={save} />);
  return save;
};

describe("UT-search-links-form-screen: the Search links page (ADR-268)", () => {
  it("opens with Search links as the current tab and all eight pages ticked", () => {
    open();
    expect(screen.getByRole("heading", { level: 1, name: "Search links" })).toBeInTheDocument();
    expect(
      within(screen.getByRole("navigation", { name: "Site content" })).getByRole("link", {
        name: "Search links",
      }),
    ).toHaveAttribute("aria-current", "page");
    const names = [
      "Home",
      "Project detail",
      "Property detail",
      "Resale and rent list",
      "Projects list",
      "Blog (list and articles)",
      "Builder profile",
      "Agent profile",
    ];
    for (const name of names) {
      expect(screen.getByRole("checkbox", { name })).toBeChecked();
    }
  });

  it("opens a new site with nothing saved: no tabs, every page ticked, and Add tab ready", () => {
    open({ pages: [...SEARCH_LINK_PAGE_KEYS], tabs: [] });
    expect(screen.queryByRole("textbox", { name: /Tab name/ })).toBeNull();
    expect(screen.getByRole("button", { name: "Add tab" })).toBeEnabled();
  });

  it("sends the pages and tabs as typed", async () => {
    const save = open();
    await userEvent.click(screen.getByRole("checkbox", { name: "Home" }));
    await userEvent.click(screen.getByRole("button", { name: "Add tab" }));
    await userEvent.type(screen.getByRole("textbox", { name: "Tab name 2" }), "Rent");
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    const sent = save.mock.calls[0]?.[0] as { pages: string[]; tabs: { name: string }[] };
    expect(sent.pages).toEqual(SEARCH_LINK_PAGE_KEYS.filter((page) => page !== "home"));
    expect(sent.tabs.map((tab) => tab.name)).toEqual(["Flats", "Rent"]);
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
  });

  it("stops at 4 tabs and 4 headings in a tab", async () => {
    const group = { heading: "H", links: [] };
    open({
      pages: [...SEARCH_LINK_PAGE_KEYS],
      tabs: Array.from({ length: 4 }, (_item, index) => ({
        name: `Tab ${index + 1}`,
        groups: [group, group, group, group],
      })),
    });
    expect(screen.getByRole("button", { name: "Add tab" })).toBeDisabled();
    for (const button of screen.getAllByRole("button", { name: "Add group" })) {
      expect(button).toBeDisabled();
    }
  });

  it("removes and reorders tabs", async () => {
    const save = open({
      pages: [...SEARCH_LINK_PAGE_KEYS],
      tabs: [
        { name: "One", groups: [] },
        { name: "Two", groups: [] },
      ],
    });
    await userEvent.click(screen.getByRole("button", { name: "Move down: One" }));
    expect(screen.getByRole("textbox", { name: "Tab name 1" })).toHaveValue("Two");
    await userEvent.click(screen.getByRole("button", { name: "Remove tab: Two" }));
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(save).toHaveBeenCalled());
    const sent = save.mock.calls[0]?.[0] as { tabs: { name: string }[] };
    expect(sent.tabs.map((tab) => tab.name)).toEqual(["One"]);
  });

  it("shows the server's problem on the box it belongs to", async () => {
    const save = vi.fn().mockResolvedValue({
      ok: false,
      code: "VALIDATION",
      message: "bad",
      fieldErrors: { "tabs.0.name": [{ key: "validation.required" }] },
    });
    open(START, save);
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(screen.getByRole("alert")).toBeInTheDocument());
    expect(screen.getByRole("textbox", { name: "Tab name 1" })).toHaveAccessibleDescription(/./);
  });
});
