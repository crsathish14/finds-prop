// @vitest-environment jsdom
import { act, render } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import messages from "@/i18n/messages/en.json";
import { ExploreWorld } from "../explore-world.client";
import type { QualitySettings } from "../quality";
import { SAMPLE_PROJECTS } from "../sample";
import type { ExploreStep } from "../state";
import type { ExploreProject } from "../types";

/** A stand-in for the three.js engine: it records what the world asks of it. */
const made = vi.hoisted(() => {
  const engines: {
    view: Mock;
    dispose: Mock;
    options: { quality: QualitySettings };
  }[] = [];
  return { engines };
});

vi.mock("../explore-canvas.client", () => ({ canDraw3d: () => true }));

vi.mock("../scene/engine", () => {
  const box = { minX: 0, maxX: 10, minZ: 0, maxZ: 10, height: 10 };
  const orbit = { target: { east: 0, up: 0, south: 0 }, radius: 100, polar: 1, azimuth: 0 };
  class ExploreEngine {
    view = vi.fn();
    dispose = vi.fn();
    clouds = 0;
    distanceShare = 1;
    maxRadius = 1000;
    current = orbit;
    constructor(readonly options: { quality: QualitySettings }) {
      made.engines.push(this);
    }
    setPlan() {}
    setPicked() {}
    setAutoTurn() {}
    closeFloors() {}
    openFloors() {
      return null;
    }
    pickFloor() {}
    frameOf() {
      return orbit;
    }
    boxOf() {
      return box;
    }
    resize() {}
    invalidate() {}
    screenOfProject() {
      return null;
    }
    screenOfFloor() {
      return null;
    }
    screenOfGround() {
      return null;
    }
  }
  return { ExploreEngine };
});

const firstBuilder = SAMPLE_PROJECTS[0]?.builderId ?? "";
const CITY: ExploreStep = {
  city: "chennai",
  pick: null,
  builder: null,
  project: null,
  floors: false,
};
const BUILDER: ExploreStep = { ...CITY, builder: firstBuilder };
const PROJECT: ExploreStep = { ...BUILDER, project: SAMPLE_PROJECTS[0]?.slug ?? null };

/** The page sends its projects again after every step: equal content, a new list. */
function resent(): ExploreProject[] {
  return structuredClone(SAMPLE_PROJECTS);
}

function world(
  projects: readonly ExploreProject[],
  step: ExploreStep,
  extra: { quality?: "strong" | "weak"; still?: boolean } = {},
) {
  return (
    <NextIntlClientProvider locale="en" messages={messages}>
      <ExploreWorld
        projects={projects}
        cityKey="chennai"
        step={step}
        onStep={() => {}}
        showTags
        floors={null}
        projectBase="/projects"
        label="Explore"
        hint={null}
        fallback={null}
        {...extra}
      />
    </NextIntlClientProvider>
  );
}

async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

describe("UT-explore-world-flight: a tap flies all the way (fix: flight cut short)", () => {
  beforeEach(() => {
    made.engines.length = 0;
  });
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("keeps the engine and its flight when the page sends the same projects again", async () => {
    const view = render(world(resent(), CITY));
    await vi.waitFor(() => expect(made.engines).toHaveLength(1));
    const engine = made.engines[0];
    engine?.view.mockClear();

    // The tap: the optimistic step starts the flight.
    view.rerender(world(resent(), BUILDER));
    await settle();
    expect(engine?.view).toHaveBeenCalledTimes(1);
    expect(engine?.view).toHaveBeenLastCalledWith(expect.anything(), true);

    // The server's answer: the same step and an equal (new) list of projects.
    view.rerender(world(resent(), BUILDER));
    await settle();
    expect(made.engines).toHaveLength(1);
    expect(engine?.dispose).not.toHaveBeenCalled();
    expect(engine?.view).toHaveBeenCalledTimes(1);
  });

  it("flies on from where the camera is when the next step comes with a new list", async () => {
    const view = render(world(resent(), BUILDER));
    await vi.waitFor(() => expect(made.engines).toHaveLength(1));
    const engine = made.engines[0];
    engine?.view.mockClear();

    view.rerender(world(resent(), PROJECT));
    await settle();
    expect(made.engines).toHaveLength(1);
    expect(engine?.dispose).not.toHaveBeenCalled();
    expect(engine?.view).toHaveBeenCalledTimes(1);
    expect(engine?.view).toHaveBeenLastCalledWith(expect.anything(), true);

    // Back (the browser's own, or a tap on the ground) flies too.
    view.rerender(world(resent(), BUILDER));
    await settle();
    expect(made.engines).toHaveLength(1);
    expect(engine?.view).toHaveBeenCalledTimes(2);
    expect(engine?.view).toHaveBeenLastCalledWith(expect.anything(), true);
  });

  it("still makes a new engine for a different city", async () => {
    const view = render(world(resent(), CITY));
    await vi.waitFor(() => expect(made.engines).toHaveLength(1));
    view.rerender(world(resent().slice(0, 3), CITY));
    await vi.waitFor(() => expect(made.engines).toHaveLength(2));
    expect(made.engines[0]?.dispose).toHaveBeenCalledTimes(1);
  });
});

describe("UT-explore-world-finish: the real-looking finish (plan step 7)", () => {
  beforeEach(() => {
    made.engines.length = 0;
  });
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("draws strong devices with the finish, and a still picture (the Design Lab's) without it", async () => {
    render(world(resent(), CITY, { quality: "strong" }));
    await vi.waitFor(() => expect(made.engines).toHaveLength(1));
    expect(made.engines[0]?.options.quality.realistic).toBe(true);
    render(world(resent(), CITY, { quality: "strong", still: true }));
    await vi.waitFor(() => expect(made.engines).toHaveLength(2));
    expect(made.engines[1]?.options.quality.realistic).toBe(false);
    expect(made.engines[1]?.options.quality.shadows).toBe(true);
  });
});
