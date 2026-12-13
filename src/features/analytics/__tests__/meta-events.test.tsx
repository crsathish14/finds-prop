// @vitest-environment jsdom
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import { metaContactAttributes } from "../contact-attributes";
import { resetChoiceForTests, writeChoice } from "../consent";
import {
  resetMetaEventsForTests,
  trackMetaContact,
  trackMetaLead,
  trackMetaSchedule,
  trackMetaSearch,
  trackMetaViewContent,
} from "../events";
import { MetaContactClicks, MetaSearch, MetaViewContent } from "../meta-events.client";

type PixelWindow = Window & { fbq?: unknown };

let fbq: Mock<(...args: unknown[]) => void>;
const installPixel = () => {
  fbq = vi.fn();
  (window as PixelWindow).fbq = fbq;
};

beforeEach(() => {
  window.localStorage.clear();
  resetChoiceForTests();
  resetMetaEventsForTests();
  fbq = vi.fn();
});
afterEach(() => {
  vi.useRealTimers();
  resetMetaEventsForTests();
  delete (window as PixelWindow).fbq;
});

/** Every parameter value that reached Meta, flattened, to check nothing personal is in it. */
const sentText = () => JSON.stringify(fbq.mock.calls);

describe("UT-meta-events: consent", () => {
  it("sends nothing, and keeps nothing, before the visitor accepted", () => {
    vi.useFakeTimers();
    trackMetaViewContent({ type: "property", id: "abc123", category: "sale", price: 5_000_000 });
    trackMetaLead({ type: "property", id: "abc123", eventID: "k1" });
    installPixel();
    writeChoice("accepted");
    vi.advanceTimersByTime(20_000);
    expect(fbq).not.toHaveBeenCalled();
  });

  it("sends nothing after Reject, even where a Pixel exists", () => {
    installPixel();
    writeChoice("rejected");
    trackMetaSearch({ type: "property", city: "Chennai" });
    trackMetaContact({ method: "call", type: "project", id: "green-acres" });
    expect(fbq).not.toHaveBeenCalled();
  });

  it("is a no-op where the Pixel is not loaded (no id outside production)", () => {
    vi.useFakeTimers();
    writeChoice("accepted");
    trackMetaSearch({ type: "project", city: "Chennai" });
    vi.advanceTimersByTime(20_000);
    installPixel();
    vi.advanceTimersByTime(1_000);
    expect(fbq).not.toHaveBeenCalled();
  });

  it("waits briefly, after Accept only, for the Pixel's script that the same render puts in the page", () => {
    vi.useFakeTimers();
    writeChoice("accepted");
    trackMetaViewContent({ type: "project", id: "green-acres", category: "apartment" });
    expect(fbq).not.toHaveBeenCalled();
    installPixel();
    vi.advanceTimersByTime(300);
    expect(fbq).toHaveBeenCalledWith("track", "ViewContent", expect.any(Object));
  });
});

describe("UT-meta-events: what each event carries", () => {
  beforeEach(() => {
    installPixel();
    writeChoice("accepted");
  });

  it("ViewContent: id, type, category, price in rupees, INR and city", () => {
    trackMetaViewContent({
      type: "property",
      id: "abc123",
      category: "rent",
      propertyType: "apartment",
      price: 25_000.4,
      city: "Madurai",
    });
    expect(fbq).toHaveBeenCalledWith("track", "ViewContent", {
      content_ids: ["abc123"],
      content_type: "property",
      content_category: "rent",
      property_type: "apartment",
      value: 25_000,
      currency: "INR",
      city: "Madurai",
    });
  });

  it("ViewContent for a project: its slug, its property type, the total price and its city", () => {
    trackMetaViewContent({
      type: "project",
      id: "kadal-vista",
      category: "apartment",
      price: 7_800_000,
      city: "Chennai",
    });
    expect(fbq).toHaveBeenCalledWith("track", "ViewContent", {
      content_ids: ["kadal-vista"],
      content_type: "project",
      content_category: "apartment",
      value: 7_800_000,
      currency: "INR",
      city: "Chennai",
    });
  });

  it("ViewContent without a price or a city leaves value, currency and city out", () => {
    trackMetaViewContent({ type: "project", id: "green-acres", category: "project", price: null });
    expect(fbq).toHaveBeenCalledWith("track", "ViewContent", {
      content_ids: ["green-acres"],
      content_type: "project",
      content_category: "project",
    });
  });

  it("Search: the picked filters and the city, budget in INR", () => {
    trackMetaSearch({
      type: "property",
      city: "Chennai",
      listingType: "sale",
      propertyType: "villa",
      bhk: 3,
      minPrice: 4_000_000,
      maxPrice: 9_000_000,
    });
    expect(fbq).toHaveBeenCalledWith("track", "Search", {
      content_type: "property",
      content_category: "sale",
      property_type: "villa",
      bhk: 3,
      min_price: 4_000_000,
      max_price: 9_000_000,
      currency: "INR",
      city: "Chennai",
    });
  });

  it("Search with the city only has no currency", () => {
    trackMetaSearch({ type: "project", city: "Chennai" });
    expect(fbq).toHaveBeenCalledWith("track", "Search", {
      content_type: "project",
      city: "Chennai",
    });
  });

  it("Contact: the method and what it is about", () => {
    trackMetaContact({ method: "whatsapp", type: "project", id: "green-acres" });
    trackMetaContact({ method: "call", type: "agent" });
    expect(fbq).toHaveBeenNthCalledWith(1, "track", "Contact", {
      content_type: "project",
      content_ids: ["green-acres"],
      contact_method: "whatsapp",
    });
    expect(fbq).toHaveBeenNthCalledWith(2, "track", "Contact", {
      content_type: "agent",
      contact_method: "call",
    });
  });

  it("Lead and Schedule carry the eventID the server can send again later", () => {
    trackMetaLead({ type: "property", id: "abc123", eventID: "6f1c-key" });
    trackMetaSchedule({ type: "project", id: "green-acres", eventID: "9a2d-key" });
    expect(fbq).toHaveBeenNthCalledWith(
      1,
      "track",
      "Lead",
      { content_type: "property", content_ids: ["abc123"] },
      { eventID: "6f1c-key" },
    );
    expect(fbq).toHaveBeenNthCalledWith(
      2,
      "track",
      "Schedule",
      { content_type: "project", content_ids: ["green-acres"] },
      { eventID: "9a2d-key" },
    );
  });

  it("never passes advanced-matching data: no user data argument, no name, phone or email keys", () => {
    trackMetaLead({ type: "project", eventID: "k" });
    trackMetaViewContent({ type: "property", id: "abc123", category: "sale", price: 1 });
    for (const args of fbq.mock.calls) {
      expect(args[0]).toBe("track");
      expect(args.length).toBeLessThanOrEqual(4);
    }
    expect(sentText()).not.toMatch(/"(em|ph|fn|ln|name|phone|email|external_id|search_string)"/);
  });
});

describe("UT-meta-events: the page trackers", () => {
  it("ViewContent is sent once per page, and only once the visitor accepts", () => {
    installPixel();
    const { rerender } = render(
      <MetaViewContent type="property" id="abc123" category="sale" price={100} city="Chennai" />,
    );
    expect(fbq).not.toHaveBeenCalled();
    act(() => writeChoice("accepted"));
    expect(fbq).toHaveBeenCalledTimes(1);
    rerender(
      <MetaViewContent type="property" id="abc123" category="sale" price={100} city="Chennai" />,
    );
    expect(fbq).toHaveBeenCalledTimes(1);
    rerender(<MetaViewContent type="property" id="xyz789" category="rent" />);
    expect(fbq).toHaveBeenCalledTimes(2);
    expect(fbq).toHaveBeenLastCalledWith("track", "ViewContent", {
      content_ids: ["xyz789"],
      content_type: "property",
      content_category: "rent",
    });
  });

  it("Search is sent again only when the filters change", () => {
    installPixel();
    writeChoice("accepted");
    const { rerender } = render(<MetaSearch type="property" city="Chennai" listingType="sale" />);
    rerender(<MetaSearch type="property" city="Chennai" listingType="sale" />);
    expect(fbq).toHaveBeenCalledTimes(1);
    rerender(<MetaSearch type="property" city="Chennai" listingType="rent" />);
    expect(fbq).toHaveBeenCalledTimes(2);
  });
});

describe("UT-meta-events: Contact from a marked link", () => {
  beforeEach(() => {
    installPixel();
    writeChoice("accepted");
  });

  it("counts a press on a marked Call or WhatsApp link, and nothing else", () => {
    render(
      <div>
        <MetaContactClicks />
        <a href="tel:+919999999999" {...metaContactAttributes("call", "project", "green-acres")}>
          <span>Call</span>
        </a>
        <a href="https://wa.me/919999999999" {...metaContactAttributes("whatsapp", "builder")}>
          WhatsApp
        </a>
        <a href="tel:+918888888888">Unmarked</a>
        <a href="tel:1" data-meta-contact="sms" data-meta-type="project">
          Unknown method
        </a>
      </div>,
    );
    fireEvent.click(screen.getByText("Call"));
    fireEvent.click(screen.getByText("WhatsApp"));
    fireEvent.click(screen.getByText("Unmarked"));
    fireEvent.click(screen.getByText("Unknown method"));
    expect(fbq).toHaveBeenCalledTimes(2);
    expect(fbq).toHaveBeenNthCalledWith(1, "track", "Contact", {
      content_type: "project",
      content_ids: ["green-acres"],
      contact_method: "call",
    });
    expect(fbq).toHaveBeenNthCalledWith(2, "track", "Contact", {
      content_type: "builder",
      contact_method: "whatsapp",
    });
    expect(sentText()).not.toContain("9999999999");
  });

  it("leaves out an id that is not a public id", () => {
    render(
      <div>
        <MetaContactClicks />
        <a href="tel:1" data-meta-contact="call" data-meta-type="project" data-meta-id="+91 99999">
          Odd
        </a>
      </div>,
    );
    fireEvent.click(screen.getByText("Odd"));
    expect(fbq).toHaveBeenCalledWith("track", "Contact", {
      content_type: "project",
      contact_method: "call",
    });
  });

  it("stops listening when the Pixel goes away", () => {
    const { unmount } = render(<MetaContactClicks />);
    unmount();
    render(
      <a href="tel:1" {...metaContactAttributes("call", "agent")}>
        Call
      </a>,
    );
    fireEvent.click(screen.getByText("Call"));
    expect(fbq).not.toHaveBeenCalled();
  });
});
