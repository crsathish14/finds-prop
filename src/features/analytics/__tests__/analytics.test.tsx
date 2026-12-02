// @vitest-environment jsdom
import { act, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import en from "@/i18n/messages/en.json";
import { renderWithMessages } from "../../../../tests/render-intl";
import { AnalyticsChoiceControl, AnalyticsHost } from "../analytics.client";
import { MEASUREMENT_ID, readChoice, resetChoiceForTests, writeChoice } from "../consent";

vi.mock("next/script", () => ({
  default: ({ id, src }: { id?: string; src?: string }) => (
    <span data-testid="script" data-id={id ?? ""} data-src={src ?? ""} />
  ),
}));

const ID = "G-7RV7PQ211H";
const words = en.analytics;

beforeEach(() => {
  window.localStorage.clear();
  resetChoiceForTests();
});
afterEach(() => vi.restoreAllMocks());

describe("UT-analytics: the measurement id", () => {
  it("accepts a GA4 id only", () => {
    expect(MEASUREMENT_ID.test(ID)).toBe(true);
    for (const bad of ["GTM-5SVQQZSR", "UA-1234-1", "G-", "g-7rv7pq211h", "G-ABC'+alert(1)+'"]) {
      expect(MEASUREMENT_ID.test(bad)).toBe(false);
    }
  });
});

describe("UT-analytics: the cookie question and the tag", () => {
  it("asks first and loads nothing until the visitor answers", () => {
    renderWithMessages(<AnalyticsHost measurementId={ID} />);
    expect(screen.getByRole("region", { name: words.banner.label })).toBeInTheDocument();
    expect(screen.queryByTestId("script")).toBeNull();
  });

  it("loads the GA4 tag after Accept and remembers the choice", () => {
    renderWithMessages(<AnalyticsHost measurementId={ID} />);
    act(() => {
      fireEvent.click(screen.getByRole("button", { name: words.banner.accept }));
    });
    expect(screen.queryByRole("region", { name: words.banner.label })).toBeNull();
    const sources = screen.getAllByTestId("script").map((node) => node.getAttribute("data-src"));
    expect(sources).toContain(`https://www.googletagmanager.com/gtag/js?id=${ID}`);
    expect(readChoice()).toBe("accepted");
  });

  it("loads nothing after Reject and does not ask again", () => {
    renderWithMessages(<AnalyticsHost measurementId={ID} />);
    act(() => {
      fireEvent.click(screen.getByRole("button", { name: words.banner.reject }));
    });
    expect(screen.queryByRole("region", { name: words.banner.label })).toBeNull();
    expect(screen.queryByTestId("script")).toBeNull();
    expect(readChoice()).toBe("rejected");
  });

  it("renders nothing for an id that is not a GA4 id", () => {
    writeChoice("accepted");
    renderWithMessages(<AnalyticsHost measurementId="GTM-5SVQQZSR" />);
    expect(screen.queryByTestId("script")).toBeNull();
  });

  it("keeps the choice for the visit when storage refuses", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    writeChoice("rejected");
    expect(readChoice()).toBe("rejected");
  });
});

describe("UT-analytics: changing the answer on the cookies page", () => {
  it("turns analytics on from off", () => {
    writeChoice("rejected");
    renderWithMessages(<AnalyticsChoiceControl />);
    expect(screen.getByText(words.choice.off)).toBeInTheDocument();
    act(() => {
      fireEvent.click(screen.getByRole("button", { name: words.choice.turnOn }));
    });
    expect(readChoice()).toBe("accepted");
    expect(screen.getByText(words.choice.on)).toBeInTheDocument();
  });
});
