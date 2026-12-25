// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { SearchLinkBlock } from "../search-link-block";

const WORDS = { seeMore: "See more", seeLess: "See less" };
const MANY = Array.from({ length: 10 }, (_item, index) => ({
  label: `Flats in area ${index + 1}`,
  href: `/resale-and-rent?area=${index + 1}`,
}));
const TABS = [
  {
    id: "search-links-1",
    name: "Buy",
    groups: [
      { heading: "By area", links: MANY },
      { heading: "By budget", links: [{ label: "Under 50 lakh", href: "/resale-and-rent" }] },
    ],
  },
  {
    id: "search-links-2",
    name: "Rent",
    groups: [
      {
        heading: "Near you",
        links: [
          { label: "Rent in Adyar", href: "/resale-and-rent" },
          {
            label: "Partner",
            href: "https://partner.example",
            external: true,
            newTabLabel: "(opens in a new tab)",
          },
        ],
      },
    ],
  },
];

function Example() {
  return <SearchLinkBlock tabs={TABS} label="Search links" words={WORDS} />;
}

describe("SearchLinkBlock (ADR-268)", () => {
  it("draws nothing without tabs", () => {
    const { container } = render(<SearchLinkBlock tabs={[]} label="Search links" words={WORDS} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("is a labelled region with a tab list, the first tab selected", () => {
    render(<Example />);
    expect(screen.getByRole("region", { name: "Search links" })).toBeInTheDocument();
    expect(screen.getByRole("tablist", { name: "Search links" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Buy" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: "Rent" })).toHaveAttribute("aria-selected", "false");
    expect(screen.getByRole("tabpanel", { name: "Buy" })).toBeVisible();
  });

  it("keeps every link in the HTML, in tabs that are not selected too", () => {
    const { container } = render(<Example />);
    expect(container.querySelectorAll("a")).toHaveLength(MANY.length + 1 + 2);
    expect(container.querySelector('a[href="https://partner.example"]')).not.toBeNull();
    // The unselected tab's panel is hidden, not left out.
    const hidden = container.querySelector("#search-links-2-panel");
    expect(hidden).toHaveAttribute("hidden");
  });

  it("opens a tab on click and moves between tabs with the arrow keys, Home and End", async () => {
    render(<Example />);
    await userEvent.click(screen.getByRole("tab", { name: "Rent" }));
    expect(screen.getByRole("tabpanel", { name: "Rent" })).toBeVisible();
    expect(document.getElementById("search-links-1-panel")).not.toBeVisible();
    screen.getByRole("tab", { name: "Rent" }).focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(screen.getByRole("tab", { name: "Buy" })).toHaveFocus();
    expect(screen.getByRole("tab", { name: "Buy" })).toHaveAttribute("aria-selected", "true");
    await userEvent.keyboard("{End}");
    expect(screen.getByRole("tab", { name: "Rent" })).toHaveFocus();
    await userEvent.keyboard("{Home}");
    expect(screen.getByRole("tab", { name: "Buy" })).toHaveFocus();
    await userEvent.keyboard("{ArrowLeft}");
    expect(screen.getByRole("tab", { name: "Rent" })).toHaveFocus();
  });

  it("puts only the selected tab in the Tab order", () => {
    render(<Example />);
    expect(screen.getByRole("tab", { name: "Buy" })).toHaveAttribute("tabindex", "0");
    expect(screen.getByRole("tab", { name: "Rent" })).toHaveAttribute("tabindex", "-1");
  });

  it("sits on the footer's dark surface with a thin dark line, and no light background", () => {
    render(<Example />);
    const region = screen.getByRole("region", { name: "Search links" });
    expect(region).toHaveClass("on-dark", "bg-dark", "text-on-dark", "border-dark-line");
    expect(region).not.toHaveClass("bg-canvas-sunken");
    expect(screen.getByRole("tab", { name: "Buy" })).toHaveClass("aria-selected:text-on-dark");
    expect(screen.getByRole("tab", { name: "Rent" })).toHaveClass("text-on-dark-muted");
  });

  it("lists links vertically in up to four equal columns, 44 px on touch and 28 px with a pointer", () => {
    render(<Example />);
    const panel = screen.getByRole("tabpanel");
    expect(panel).toHaveClass("md:grid-cols-2", "lg:grid-cols-4");
    const link = screen.getByRole("link", { name: "Under 50 lakh" });
    expect(link).toHaveClass("min-h-11", "md:pointer-fine:min-h-7");
    expect(link.closest("ul")).toHaveClass("md:grid-cols-1");
  });

  it("sizes headings 16 px semi-bold and links 14 px", () => {
    render(<Example />);
    const heading = screen.getByRole("heading", { name: "By area" });
    expect(heading).toHaveClass("text-body", "font-semibold");
    expect(screen.getByRole("link", { name: "Under 50 lakh" })).toHaveClass("text-small");
  });

  it("folds a long list on phones behind See more, and every link stays in the page", async () => {
    render(<Example />);
    const panel = within(screen.getByRole("tabpanel", { name: "Buy" }));
    const ninth = panel.getByText("Flats in area 9").closest("li");
    expect(ninth).toHaveClass("hidden", "md:block");
    expect(panel.getByRole("button", { name: "See more" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    await userEvent.click(panel.getByRole("button", { name: "See more" }));
    expect(panel.getByRole("button", { name: "See less" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    expect(panel.getByText("Flats in area 9").closest("li")).not.toHaveClass("hidden");
  });

  it("draws no See more for a short list, and marks an outside link as opening a new tab", () => {
    render(<Example />);
    const budget = screen.getByRole("heading", { name: "By budget" }).parentElement as HTMLElement;
    expect(within(budget).queryByRole("button")).toBeNull();
    const partner = screen.getByRole("link", { name: /Partner/, hidden: true });
    expect(partner).toHaveAttribute("target", "_blank");
  });
});
