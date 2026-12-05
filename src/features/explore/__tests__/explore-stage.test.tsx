// @vitest-environment jsdom
import { act, render } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import messages from "@/i18n/messages/en.json";
import { ExploreStage } from "../explore-stage.client";
import { SAMPLE_PROJECTS } from "../sample";

/** The router and the address the stage reads; the world itself is a stand-in (the engine is tested elsewhere). */
const nav = vi.hoisted(() => ({
  router: { push: vi.fn(), back: vi.fn(), refresh: vi.fn() },
  search: { current: new URLSearchParams() },
}));
const world = vi.hoisted(() => ({ arrive: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => nav.router,
  useSearchParams: () => nav.search.current,
}));
vi.mock("../explore-world.client", () => ({
  arriveFromClouds: world.arrive,
  ExploreWorld: () => null,
}));
vi.mock("@/features/analytics", () => ({ trackAnalyticsEvent: () => undefined }));

type StageOptions = {
  headerCity: string;
  city?: string;
  mode?: "city" | "builder" | "guest-city";
};

function stage({ headerCity, city = "chennai", mode = "city" }: StageOptions) {
  return (
    <NextIntlClientProvider locale="en" messages={messages}>
      <ExploreStage
        mode={mode}
        projects={SAMPLE_PROJECTS}
        cityKey={city === "chennai" || city === "madurai" ? city : null}
        city={city}
        cityName="Chennai"
        headerCity={headerCity}
        initialFloors={null}
        loadFloors={async () => ({ ok: true, data: { floors: [] } })}
        projectBase="/projects"
        panel={null}
        signIn={null}
        fallback={null}
        accessibleList={null}
      />
    </NextIntlClientProvider>
  );
}

/** Opens the page at an address: the browser's own and the one `useSearchParams` gives. */
function openAt(query: string) {
  window.history.replaceState(null, "", query ? `/explore?${query}` : "/explore");
  nav.search.current = new URLSearchParams(query);
}

async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

describe("UT-explore-header-city-stage: the world follows the header's city (owner 5 Dec 2026)", () => {
  beforeEach(() => {
    openAt("city=chennai&evening=1");
  });
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("does nothing on the first load: the address's own city wins over the header's", async () => {
    render(stage({ headerCity: "madurai" }));
    await settle();
    expect(nav.router.push).not.toHaveBeenCalled();
    expect(world.arrive).not.toHaveBeenCalled();
  });

  it("goes down into the new city once through the clouds, keeping the evening flag", async () => {
    const view = render(stage({ headerCity: "chennai" }));
    await settle();

    view.rerender(stage({ headerCity: "madurai" }));
    await settle();
    expect(world.arrive).toHaveBeenCalledTimes(1);
    expect(nav.router.push).toHaveBeenCalledTimes(1);
    expect(nav.router.push).toHaveBeenCalledWith("/explore?city=madurai&evening=1", {
      scroll: false,
    });

    // Later renders with the same header city move nothing.
    view.rerender(stage({ headerCity: "madurai" }));
    await settle();
    expect(nav.router.push).toHaveBeenCalledTimes(1);
  });

  it("clears the builder, project and floors on the way", async () => {
    const project = SAMPLE_PROJECTS[0];
    openAt(`city=chennai&b=${project?.builderId ?? ""}&p=${project?.slug ?? ""}&floors=1`);
    const view = render(stage({ headerCity: "chennai" }));
    await settle();
    view.rerender(stage({ headerCity: "madurai" }));
    await settle();
    expect(nav.router.push).toHaveBeenCalledTimes(1);
    expect(nav.router.push).toHaveBeenCalledWith("/explore?city=madurai", { scroll: false });
  });

  it("does nothing when the header's new city is already on screen", async () => {
    openAt("city=madurai");
    const view = render(stage({ headerCity: "chennai", city: "madurai" }));
    await settle();
    view.rerender(stage({ headerCity: "madurai", city: "madurai" }));
    await settle();
    expect(nav.router.push).not.toHaveBeenCalled();
  });

  it("opens a city without a hand-drawn ground like any address for it, without the flight", async () => {
    const view = render(stage({ headerCity: "chennai" }));
    await settle();
    view.rerender(stage({ headerCity: "coimbatore" }));
    await settle();
    expect(world.arrive).not.toHaveBeenCalled();
    expect(nav.router.push).toHaveBeenCalledWith("/explore?city=coimbatore&evening=1", {
      scroll: false,
    });
  });

  it("moves a guest's made-up city too, but not a guest's builder world", async () => {
    const guest = render(stage({ headerCity: "chennai", mode: "guest-city" }));
    await settle();
    guest.rerender(stage({ headerCity: "madurai", mode: "guest-city" }));
    await settle();
    expect(nav.router.push).toHaveBeenCalledTimes(1);
    guest.unmount();

    const builder = render(stage({ headerCity: "madurai", mode: "builder" }));
    await settle();
    builder.rerender(stage({ headerCity: "chennai", mode: "builder" }));
    await settle();
    expect(nav.router.push).toHaveBeenCalledTimes(1);
  });

  it("writes the city on screen into an address that has none, without a new history entry", async () => {
    openAt("evening=1");
    const before = window.history.length;
    render(stage({ headerCity: "chennai" }));
    await settle();
    expect(window.location.search).toBe("?evening=1&city=chennai");
    expect(window.history.length).toBe(before);
    expect(nav.router.push).not.toHaveBeenCalled();
  });
});
