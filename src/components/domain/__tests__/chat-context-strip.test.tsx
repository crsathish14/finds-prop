// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import messages from "@/i18n/messages/en.json";
import { renderWithMessages } from "../../../../tests/render-intl";
import { ChatContextStrip, type ChatContextItem } from "../chat-context-strip";

const words = messages.ai.context;
const COVER = { src: "/design-lab/listings/home-a.svg", alt: "A house" };

const SALE: ChatContextItem = {
  kind: "home",
  home: {
    href: "/properties/3-bhk-velachery-abc123",
    title: "3 BHK apartment with clubhouse",
    locality: "Velachery",
    city: "Chennai",
    rupees: 1_25_00_000,
    listingType: "sale",
    cover: COVER,
  },
};

function strip() {
  return screen.getByRole("group", { name: words.label });
}

describe("ChatContextStrip: what the chat is asking about", () => {
  it("shows a home for sale as one link back to its page, with the place and the price", () => {
    renderWithMessages(<ChatContextStrip item={SALE} onRemove={vi.fn()} />);
    const group = strip();
    expect(group).toHaveTextContent(words.label);
    const link = within(group).getByRole("link", { name: "3 BHK apartment with clubhouse" });
    expect(link).toHaveAttribute("href", "/properties/3-bhk-velachery-abc123");
    expect(group).toHaveTextContent("Velachery, Chennai");
    expect(group).toHaveTextContent("₹1.25 Cr");
  });

  it("shows a rent price per month, from the listing type", () => {
    renderWithMessages(
      <ChatContextStrip
        item={{ kind: "home", home: { ...SALE.home, rupees: 32_000, listingType: "rent" } }}
        onRemove={vi.fn()}
      />,
    );
    expect(strip()).toHaveTextContent("/mo");
  });

  it("shows a project's developer and its price with what the price means", () => {
    renderWithMessages(
      <ChatContextStrip
        item={{
          kind: "project",
          project: {
            href: "/projects/kadal-vista",
            name: "Kadal Vista",
            developerName: "Kadal Homes",
            priceRupees: 78_00_000,
            priceType: "basic",
            cover: null,
          },
        }}
        onRemove={vi.fn()}
      />,
    );
    const group = strip();
    expect(within(group).getByRole("link", { name: "Kadal Vista" })).toHaveAttribute(
      "href",
      "/projects/kadal-vista",
    );
    expect(group).toHaveTextContent("Kadal Homes");
    expect(group).toHaveTextContent("₹78 L basic price");
  });

  it("leaves out a project's missing developer and price", () => {
    renderWithMessages(
      <ChatContextStrip
        item={{ kind: "project", project: { href: "#p", name: "Marina Heights" } }}
        onRemove={vi.fn()}
      />,
    );
    expect(within(strip()).queryByRole("list")).toBeNull();
  });

  it("counts the compared homes, links to the comparison and draws at most three photos", () => {
    const home = { title: "A home", cover: COVER };
    const { container } = renderWithMessages(
      <ChatContextStrip
        item={{
          kind: "compare",
          compare: { href: "/compare?ids=a,b,c", homes: [home, { ...home, title: "B" }, home] },
        }}
        onRemove={vi.fn()}
      />,
    );
    expect(within(strip()).getByRole("link", { name: "3 homes" })).toHaveAttribute(
      "href",
      "/compare?ids=a,b,c",
    );
    expect(container.querySelector('[data-slot="chat-context-photos"]')?.children).toHaveLength(3);
  });

  it("draws the illustrated tile when there is no photo", () => {
    const { container } = renderWithMessages(
      <ChatContextStrip
        item={{ kind: "home", home: { ...SALE.home, cover: null } }}
        onRemove={vi.fn()}
      />,
    );
    expect(container.querySelector('[data-slot="card-cover-fallback"]')).not.toBeNull();
  });

  it("names ✕ for what it removes and calls onRemove when pressed", async () => {
    const onRemove = vi.fn();
    const { unmount } = renderWithMessages(<ChatContextStrip item={SALE} onRemove={onRemove} />);
    await userEvent.click(screen.getByRole("button", { name: words.remove.home }));
    expect(onRemove).toHaveBeenCalledTimes(1);
    unmount();

    renderWithMessages(
      <ChatContextStrip
        item={{ kind: "project", project: { href: "#p", name: "Marina Heights" } }}
        onRemove={vi.fn()}
      />,
    );
    expect(screen.getByRole("button", { name: words.remove.project })).toBeInTheDocument();
  });

  it("names ✕ for compared homes", () => {
    renderWithMessages(
      <ChatContextStrip
        item={{ kind: "compare", compare: { href: "#c", homes: [{ title: "A" }, { title: "B" }] } }}
        onRemove={vi.fn()}
      />,
    );
    expect(screen.getByRole("button", { name: words.remove.compare })).toBeInTheDocument();
    expect(strip()).toHaveTextContent("2 homes");
  });
});
