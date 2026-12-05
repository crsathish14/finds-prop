// @vitest-environment jsdom
import { render } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CityFollower } from "../city-follower.client";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

beforeEach(() => {
  refresh.mockClear();
  document.cookie = "fp_city=; max-age=0; path=/";
});

describe("UT-city-follower: the header's city follows the city a page moves to (owner 5 Dec 2026)", () => {
  it("does nothing on the first render: a shared link does not change the visitor's city", () => {
    render(<CityFollower cityKey="madurai" headerKey="chennai" listed />);
    expect(document.cookie).not.toContain("fp_city");
    expect(refresh).not.toHaveBeenCalled();
  });

  it("remembers a listed city the page moves to and refreshes once, so the header shows it", () => {
    const view = render(<CityFollower cityKey="chennai" headerKey="chennai" listed />);
    view.rerender(<CityFollower cityKey="madurai" headerKey="chennai" listed />);
    expect(document.cookie).toContain("fp_city=madurai");
    expect(refresh).toHaveBeenCalledTimes(1);

    // The refreshed page: the header now shows the city, and nothing is written again.
    view.rerender(<CityFollower cityKey="madurai" headerKey="madurai" listed />);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("does not loop when the page followed the header's own change", () => {
    const view = render(<CityFollower cityKey="chennai" headerKey="chennai" listed />);
    // The header changed first (its picker wrote the cookie), then the page went to that city.
    view.rerender(<CityFollower cityKey="chennai" headerKey="madurai" listed />);
    view.rerender(<CityFollower cityKey="madurai" headerKey="madurai" listed />);
    expect(document.cookie).not.toContain("fp_city");
    expect(refresh).not.toHaveBeenCalled();
  });

  it("leaves the cookie alone for a city the header does not list", () => {
    const view = render(<CityFollower cityKey="chennai" headerKey="chennai" listed />);
    view.rerender(<CityFollower cityKey="madurai" headerKey="chennai" listed={false} />);
    expect(document.cookie).not.toContain("fp_city");
    expect(refresh).not.toHaveBeenCalled();
  });
});
