// @vitest-environment jsdom
import { act, fireEvent, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import en from "@/i18n/messages/en.json";
import { renderWithMessages } from "../../../../tests/render-intl";
import { AnalyticsChoiceControl, AnalyticsHost, resetPixelPageForTests } from "../analytics.client";
import { ClarityHost } from "../clarity.client";
import {
  MEASUREMENT_ID,
  PIXEL_ID,
  readChoice,
  rejectForThisTab,
  resetChoiceForTests,
  writeChoice,
} from "../consent";

vi.mock("next/script", () => ({
  default: ({ id, src, children }: { id?: string; src?: string; children?: ReactNode }) => (
    <span
      data-testid="script"
      data-id={id ?? ""}
      data-src={src ?? ""}
      data-code={typeof children === "string" ? children : ""}
    >
      {children}
    </span>
  ),
}));

const router = vi.hoisted(() => ({ pathname: "/" }));
vi.mock("next/navigation", () => ({
  usePathname: () => router.pathname,
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

const ID = "G-7RV7PQ211H";
const PIXEL = "29733642186261131";
const FBEVENTS = "https://connect.facebook.net/en_US/fbevents.js";
const words = en.analytics;
const CONSENT_KEY = "findsprop:analytics-consent:v2";
const PREVIOUS_KEY = "findsprop:analytics-consent:v1";
const GTAG_SOURCE = `https://www.googletagmanager.com/gtag/js?id=${ID}`;

type PixelWindow = Window & { fbq?: unknown };

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  resetChoiceForTests();
  resetPixelPageForTests();
  window.history.replaceState(null, "", "/");
  router.pathname = "/";
});
afterEach(() => {
  vi.restoreAllMocks();
  delete (window as PixelWindow).fbq;
});

const sources = () =>
  screen.queryAllByTestId("script").map((node) => node.getAttribute("data-src"));
const pixelSetup = () =>
  screen
    .queryAllByTestId("script")
    .find((node) => node.getAttribute("data-id") === "meta-pixel-setup")?.textContent ?? null;

/** A new tab: the answer saved in localStorage stays; this tab's sessionStorage and copy in memory start empty. */
function openNewTab(): void {
  window.sessionStorage.clear();
  resetChoiceForTests();
}

/** A reload of the same tab: sessionStorage stays; the copy in memory is lost, as on a page load. */
function reloadTab(): void {
  resetChoiceForTests();
}

const bannerShown = (): boolean =>
  screen.queryByRole("region", { name: words.banner.label }) !== null;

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

  it("loads nothing after Reject, and the same tab stays quiet after a reload", () => {
    const view = renderWithMessages(<AnalyticsHost measurementId={ID} />);
    act(() => {
      fireEvent.click(screen.getByRole("button", { name: words.banner.reject }));
    });
    expect(screen.queryByRole("region", { name: words.banner.label })).toBeNull();
    expect(screen.queryByTestId("script")).toBeNull();
    expect(readChoice()).toBe("rejected");
    view.unmount();
    reloadTab();
    renderWithMessages(<AnalyticsHost measurementId={ID} />);
    expect(bannerShown()).toBe(false);
    expect(screen.queryByTestId("script")).toBeNull();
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

describe("UT-analytics: the Meta Pixel id (ADR-243)", () => {
  it("accepts digits only", () => {
    expect(PIXEL_ID.test(PIXEL)).toBe(true);
    for (const bad of [
      "",
      "12345",
      "2973364218626113a",
      "29733642186261131 ",
      "1'+alert(1)+'",
      "G-7RV7PQ211H",
    ]) {
      expect(PIXEL_ID.test(bad)).toBe(false);
    }
  });
});

describe("UT-analytics: the Meta Pixel behind the same cookie question (ADR-243)", () => {
  it("asks first and loads nothing from Meta until the visitor answers", () => {
    renderWithMessages(<AnalyticsHost pixelId={PIXEL} />);
    expect(screen.getByRole("region", { name: words.banner.label })).toBeInTheDocument();
    expect(screen.queryByTestId("script")).toBeNull();
  });

  it("loads both tags after one Accept", () => {
    renderWithMessages(<AnalyticsHost measurementId={ID} pixelId={PIXEL} />);
    act(() => {
      fireEvent.click(screen.getByRole("button", { name: words.banner.accept }));
    });
    expect(sources()).toContain(`https://www.googletagmanager.com/gtag/js?id=${ID}`);
    expect(sources()).toContain(FBEVENTS);
    expect(pixelSetup()).toContain(`fbq('init','${PIXEL}')`);
  });

  it("loads nothing from Meta after Reject", () => {
    renderWithMessages(<AnalyticsHost measurementId={ID} pixelId={PIXEL} />);
    act(() => {
      fireEvent.click(screen.getByRole("button", { name: words.banner.reject }));
    });
    expect(screen.queryByTestId("script")).toBeNull();
  });

  it("switches advanced matching off before init and passes no user data", () => {
    writeChoice("accepted");
    renderWithMessages(<AnalyticsHost pixelId={PIXEL} />);
    const setup = pixelSetup() ?? "";
    const autoConfig = setup.indexOf(`fbq('set','autoConfig',false,'${PIXEL}')`);
    const init = setup.indexOf(`fbq('init','${PIXEL}')`);
    expect(autoConfig).toBeGreaterThanOrEqual(0);
    expect(init).toBeGreaterThan(autoConfig);
    // init gets the id only: no third argument with email, phone or name.
    expect(setup).toContain(`fbq('init','${PIXEL}');`);
    expect(setup).toContain("fbq.disablePushState=true");
    expect(setup).not.toMatch(/\bem\b|\bph\b|email|phone|noscript|<img/);
    expect(setup.match(/'PageView'/g)).toHaveLength(1);
  });

  it("leaves a Pixel id that is not digits out, and keeps GA4", () => {
    writeChoice("accepted");
    renderWithMessages(<AnalyticsHost measurementId={ID} pixelId="2973'+alert(1)+'" />);
    expect(sources()).not.toContain(FBEVENTS);
    expect(pixelSetup()).toBeNull();
    expect(sources()).toContain(`https://www.googletagmanager.com/gtag/js?id=${ID}`);
  });

  it("renders nothing when neither id looks right", () => {
    renderWithMessages(<AnalyticsHost measurementId="GTM-5SVQQZSR" pixelId="abc" />);
    expect(screen.queryByRole("region", { name: words.banner.label })).toBeNull();
    expect(screen.queryByTestId("script")).toBeNull();
  });
});

describe("UT-analytics: Meta page views on client-side page changes (ADR-243)", () => {
  function navigate(to: string) {
    window.history.pushState(null, "", to);
    router.pathname = to.split("?")[0] ?? to;
  }

  it("counts every page change once, and not the first page twice", () => {
    const fbq = vi.fn();
    (window as PixelWindow).fbq = fbq;
    writeChoice("accepted");
    const view = renderWithMessages(<AnalyticsHost pixelId={PIXEL} />);
    // The setup script counts the first page; the watcher must not count it again.
    expect(fbq).not.toHaveBeenCalled();

    navigate("/resale-and-rent");
    view.rerender(<AnalyticsHost pixelId={PIXEL} />);
    expect(fbq).toHaveBeenCalledTimes(1);
    expect(fbq).toHaveBeenLastCalledWith("track", "PageView");

    view.rerender(<AnalyticsHost pixelId={PIXEL} />);
    expect(fbq).toHaveBeenCalledTimes(1);

    navigate("/resale-and-rent?city=chennai");
    view.rerender(<AnalyticsHost pixelId={PIXEL} />);
    expect(fbq).toHaveBeenCalledTimes(2);
  });

  it("counts the page reached through another layout (the watcher mounts again)", () => {
    const fbq = vi.fn();
    (window as PixelWindow).fbq = fbq;
    writeChoice("accepted");
    const first = renderWithMessages(<AnalyticsHost pixelId={PIXEL} />);
    first.unmount();
    navigate("/ai-search");
    renderWithMessages(<AnalyticsHost pixelId={PIXEL} />);
    expect(fbq).toHaveBeenCalledTimes(1);
  });
});

describe("UT-analytics: where the answer is kept (owner, 16 Dec 2026)", () => {
  it("saves Accept in localStorage, so it is still there in a new tab", () => {
    const view = renderWithMessages(<AnalyticsHost measurementId={ID} />);
    act(() => {
      fireEvent.click(screen.getByRole("button", { name: words.banner.accept }));
    });
    expect(window.localStorage.getItem(CONSENT_KEY)).toBe("accepted");
    expect(window.sessionStorage.getItem(CONSENT_KEY)).toBeNull();
    view.unmount();
    openNewTab();
    renderWithMessages(<AnalyticsHost measurementId={ID} />);
    expect(bannerShown()).toBe(false);
    expect(sources()).toContain(GTAG_SOURCE);
  });

  it("saves Reject in sessionStorage only, and a new tab asks again", () => {
    const view = renderWithMessages(<AnalyticsHost measurementId={ID} />);
    act(() => {
      fireEvent.click(screen.getByRole("button", { name: words.banner.reject }));
    });
    expect(window.sessionStorage.getItem(CONSENT_KEY)).toBe("rejected");
    expect(window.localStorage.getItem(CONSENT_KEY)).toBeNull();
    view.unmount();
    openNewTab();
    renderWithMessages(<AnalyticsHost measurementId={ID} />);
    expect(bannerShown()).toBe(true);
    expect(screen.queryByTestId("script")).toBeNull();
  });

  it("loads GA only once Accept is saved, never after a Reject in this tab", () => {
    const view = renderWithMessages(<AnalyticsHost measurementId={ID} />);
    act(() => {
      fireEvent.click(screen.getByRole("button", { name: words.banner.reject }));
    });
    expect(sources()).not.toContain(GTAG_SOURCE);
    view.unmount();
    openNewTab();
    renderWithMessages(<AnalyticsHost measurementId={ID} />);
    expect(sources()).not.toContain(GTAG_SOURCE);
    act(() => {
      fireEvent.click(screen.getByRole("button", { name: words.banner.accept }));
    });
    expect(sources()).toContain(GTAG_SOURCE);
  });

  it("saves the cookies page choice in localStorage, so it holds across tabs", () => {
    renderWithMessages(<AnalyticsChoiceControl />);
    act(() => {
      fireEvent.click(screen.getByRole("button", { name: words.choice.turnOn }));
    });
    expect(window.localStorage.getItem(CONSENT_KEY)).toBe("accepted");
    expect(window.sessionStorage.getItem(CONSENT_KEY)).toBeNull();
    openNewTab();
    expect(readChoice()).toBe("accepted");
    // Turn off is the same kind of write. In the browser the page then reloads; jsdom cannot reload, so the write is made here.
    writeChoice("rejected");
    openNewTab();
    expect(readChoice()).toBe("rejected");
  });

  it("keeps an Accept for the visit when storage refuses to save or to answer", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    renderWithMessages(<AnalyticsHost measurementId={ID} />);
    act(() => {
      fireEvent.click(screen.getByRole("button", { name: words.banner.accept }));
    });
    expect(readChoice()).toBe("accepted");
    expect(bannerShown()).toBe(false);
    expect(sources()).toContain(GTAG_SOURCE);
  });

  it("keeps a Reject for the visit when storage refuses to save or to answer", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    renderWithMessages(<AnalyticsHost measurementId={ID} />);
    act(() => {
      fireEvent.click(screen.getByRole("button", { name: words.banner.reject }));
    });
    expect(readChoice()).toBe("rejected");
    expect(bannerShown()).toBe(false);
    expect(screen.queryByTestId("script")).toBeNull();
  });
});

describe("UT-analytics: the v1 answer (ADR-243; owner, 16 Dec 2026)", () => {
  it("does not carry a v1 Accept over, so that visitor is asked again", () => {
    window.localStorage.setItem(PREVIOUS_KEY, "accepted");
    expect(readChoice()).toBeNull();
    renderWithMessages(<AnalyticsHost measurementId={ID} pixelId={PIXEL} />);
    expect(bannerShown()).toBe(true);
    expect(screen.queryByTestId("script")).toBeNull();
    expect(window.localStorage.getItem(PREVIOUS_KEY)).toBeNull();
    expect(window.localStorage.getItem(CONSENT_KEY)).toBeNull();
  });

  it("ignores a v1 Reject, so that visitor is asked once more", () => {
    window.localStorage.setItem(PREVIOUS_KEY, "rejected");
    expect(readChoice()).toBeNull();
    renderWithMessages(<AnalyticsHost measurementId={ID} pixelId={PIXEL} />);
    expect(bannerShown()).toBe(true);
    expect(window.localStorage.getItem(PREVIOUS_KEY)).toBeNull();
  });

  it("stores a new answer under the new version", () => {
    writeChoice("accepted");
    expect(window.localStorage.getItem(CONSENT_KEY)).toBe("accepted");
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

/** Clarity's queue, as its snippet makes it: a function with a list of the calls still waiting. */
type ClarityWindow = Window & {
  clarity?: ((...args: unknown[]) => void) & { q?: unknown[][] };
};
const CLARITY_ID = "zpu9nje40l";
const GRANTED = { ad_Storage: "denied", analytics_Storage: "granted" };
const DENIED = { ad_Storage: "denied", analytics_Storage: "denied" };

describe("UT-clarity: the tag for every visitor (owner decision, 15 Dec 2026)", () => {
  afterEach(() => {
    delete (window as ClarityWindow).clarity;
  });

  it("loads Clarity's bootstrap with the project id, and no cookie question of its own", () => {
    renderWithMessages(<ClarityHost projectId={CLARITY_ID} />);
    const script = screen.getByTestId("script");
    expect(script.getAttribute("data-id")).toBe("clarity-bootstrap");
    expect(script.getAttribute("data-code")).toContain(`"clarity","script","${CLARITY_ID}"`);
    expect(script.getAttribute("data-code")).toContain("https://www.clarity.ms/tag/");
    expect(screen.queryByRole("region", { name: words.banner.label })).toBeNull();
  });

  it("renders nothing and sends nothing for an id in the wrong shape", () => {
    writeChoice("accepted");
    renderWithMessages(<ClarityHost projectId="ZPU9NJE40L" />);
    expect(screen.queryByTestId("script")).toBeNull();
    expect((window as ClarityWindow).clarity).toBeUndefined();
  });
});

describe("UT-clarity: the consent call (owner decision, 15 Dec 2026)", () => {
  afterEach(() => {
    delete (window as ClarityWindow).clarity;
  });

  it("sends no consent call before the visitor has answered", () => {
    renderWithMessages(<ClarityHost projectId={CLARITY_ID} />);
    expect((window as ClarityWindow).clarity).toBeUndefined();
  });

  it("sends analytics granted and advertising denied after Accept", () => {
    const clarity = vi.fn();
    (window as ClarityWindow).clarity = clarity;
    renderWithMessages(<ClarityHost projectId={CLARITY_ID} />);
    act(() => {
      writeChoice("accepted");
    });
    expect(clarity).toHaveBeenCalledTimes(1);
    expect(clarity).toHaveBeenCalledWith("consentv2", GRANTED);
  });

  it("sends analytics denied and advertising denied after the cookies page turns analytics off", () => {
    const clarity = vi.fn();
    (window as ClarityWindow).clarity = clarity;
    renderWithMessages(<ClarityHost projectId={CLARITY_ID} />);
    act(() => {
      writeChoice("rejected");
    });
    expect(clarity).toHaveBeenCalledWith("consentv2", DENIED);
  });

  it("sends analytics denied after a Reject in this tab", () => {
    const clarity = vi.fn();
    (window as ClarityWindow).clarity = clarity;
    renderWithMessages(<ClarityHost projectId={CLARITY_ID} />);
    act(() => {
      rejectForThisTab();
    });
    expect(clarity).toHaveBeenLastCalledWith("consentv2", DENIED);
    expect(clarity).not.toHaveBeenCalledWith("consentv2", GRANTED);
  });

  it("sends no consent call in a new tab after a Reject in the old one, which asks again", () => {
    rejectForThisTab();
    openNewTab();
    const clarity = vi.fn();
    (window as ClarityWindow).clarity = clarity;
    renderWithMessages(<ClarityHost projectId={CLARITY_ID} />);
    expect(clarity).not.toHaveBeenCalled();
  });

  it("sends the remembered answer again on a new page load", () => {
    writeChoice("accepted");
    resetChoiceForTests();
    const clarity = vi.fn();
    (window as ClarityWindow).clarity = clarity;
    renderWithMessages(<ClarityHost projectId={CLARITY_ID} />);
    expect(clarity).toHaveBeenCalledWith("consentv2", GRANTED);
  });

  it("queues the answer when Clarity's tag has not loaded yet, as its snippet does", () => {
    renderWithMessages(<ClarityHost projectId={CLARITY_ID} />);
    act(() => {
      writeChoice("rejected");
    });
    expect((window as ClarityWindow).clarity?.q).toEqual([["consentv2", DENIED]]);
  });

  it("sends nothing for an id in the wrong shape, even after Accept", () => {
    writeChoice("accepted");
    renderWithMessages(<ClarityHost projectId="abc" />);
    expect((window as ClarityWindow).clarity).toBeUndefined();
  });
});
