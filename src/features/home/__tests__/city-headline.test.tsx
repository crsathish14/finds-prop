// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { Suspense, type ReactElement, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ chosen: undefined as { name: string } | undefined }));

vi.mock("@/features/cities", () => ({ getChosenCity: async () => state.chosen }));

const { CityHeadline } = await import("../city-headline");

// What the page renders round the headline: the h1 is a plain element, only the words sit in CityHeadline.
const words = (name: string | undefined) => <span>Homes in {name ?? "TN"}</span>;

type Reader = ReactElement<{ render: (name: string | undefined) => ReactNode }>;

/** Calls the async reader component the Suspense holds, as the server would, and returns what it renders. */
async function readCookie(element: ReactElement): Promise<ReactNode> {
  const reader = (element.props as { children: Reader }).children;
  const component = reader.type as (props: Reader["props"]) => Promise<ReactNode>;
  return component(reader.props);
}

beforeEach(() => {
  state.chosen = undefined;
});

describe("UT-city-headline: only the headline's words wait for the city cookie (owner, 9 Dec)", () => {
  it("renders the words for the site's region as the Suspense fallback, in the same place and shape", () => {
    const element = CityHeadline({ siteRegion: "Chennai", render: words });
    expect(element.type).toBe(Suspense);
    const fallback = (element.props as { fallback: ReactNode }).fallback;
    render(<h1>{fallback}</h1>);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Homes in Chennai");
  });

  it("falls back to the words with no name when the site has no region", () => {
    const element = CityHeadline({ siteRegion: undefined, render: words });
    const fallback = (element.props as { fallback: ReactNode }).fallback;
    render(<h1>{fallback}</h1>);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Homes in TN");
  });

  it("hands the chosen city to the words once the cookie is read", async () => {
    state.chosen = { name: "Madurai" };
    const element = CityHeadline({ siteRegion: "Chennai", render: words });
    render(<h1>{await readCookie(element)}</h1>);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Homes in Madurai");
  });

  it("hands undefined when no city is chosen, so the page uses the site's region", async () => {
    const element = CityHeadline({ siteRegion: "Chennai", render: words });
    render(<h1>{await readCookie(element)}</h1>);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Homes in TN");
  });
});
