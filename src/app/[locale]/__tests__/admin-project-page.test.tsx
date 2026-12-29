import { isValidElement, type ReactElement, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const flags = vi.hoisted(() => ({ explore3d: true }));
const getProjectElevation = vi.hoisted(() => vi.fn());
const notFound = vi.hoisted(() =>
  vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
);

function ProjectElevationBox() {
  return null;
}
function ProjectWizard() {
  return null;
}

vi.mock("next/navigation", () => ({ notFound }));
vi.mock("@/features/explore", () => ({
  ELEVATION_KINDS: ["apartment", "flat", "office"],
  getProjectElevation,
  ProjectElevationBox,
}));
vi.mock("@/features/project-editor", async () => {
  const zod = await import("zod");
  return {
    getBuilderOptions: async () => [],
    getFormOptions: async () => [],
    getProjectForEdit: async () => ({ id: PROJECT }),
    getExtraBoxes: async () => [],
    ProjectWizard,
    createDraft: vi.fn(),
    saveDraftStep: vi.fn(),
    saveDraftAdmin: vi.fn(),
    submitProject: vi.fn(),
    createMyDraft: vi.fn(),
    saveMyDraftStep: vi.fn(),
    submitMyProject: vi.fn(),
    projectIdSchema: zod.z.object({ projectId: zod.z.uuid() }),
    updateProject: vi.fn(),
    updateMyProject: vi.fn(),
  };
});
vi.mock("@/features/search", () => ({ AdminPlacePicker: () => null }));
vi.mock("@/features/site", () => ({
  getTranslate: async () => (key: string) => key,
  getFeatureFlags: () => ({
    aiSearch: false,
    mapView: false,
    pgListings: false,
    buyerInterest: false,
    explore3d: flags.explore3d,
  }),
}));

const PROJECT = "00000000-0000-4000-8000-000000000001";

const { default: AdminEditPage } = await import("../(portal)/admin/projects/[id]/page");
const { default: BuilderEditPage } = await import("../(portal)/builder/projects/[id]/page");

function stateOf(propertyType: string | null) {
  return {
    projectId: PROJECT,
    slug: "sample",
    name: "Sample",
    propertyType,
    towerCount: 1,
    floorCount: 3,
    elevation: null,
    previous: null,
  };
}

/** Every element of a rendered tree (the page's own output, components not called). */
function elementsOf(node: ReactNode): ReactElement[] {
  if (Array.isArray(node)) return node.flatMap(elementsOf);
  if (!isValidElement(node)) return [];
  const props = node.props as { children?: ReactNode };
  return [node, ...elementsOf(props.children)];
}

function boxesIn(node: ReactNode) {
  return elementsOf(node).filter((element) => element.type === ProjectElevationBox);
}

const params = Promise.resolve({ id: PROJECT });
const searchParams = Promise.resolve({});

describe("UT-elevation-page: the admin project page's 3D building box (ADR-237, plan PR 3)", () => {
  beforeEach(() => {
    flags.explore3d = true;
    getProjectElevation.mockReset();
  });

  it("shows the box under the steps for an apartment while the 3D view is on", async () => {
    getProjectElevation.mockResolvedValue(stateOf("apartment"));
    const page = await AdminEditPage({ params, searchParams });
    expect(getProjectElevation).toHaveBeenCalledWith(PROJECT);
    const boxes = boxesIn(page);
    expect(boxes).toHaveLength(1);
    expect((boxes[0]?.props as { initial: { projectId: string } }).initial.projectId).toBe(PROJECT);
    expect(elementsOf(page).some((element) => element.type === ProjectWizard)).toBe(true);
  });

  it("shows it for a flat and an office too", async () => {
    for (const kind of ["flat", "office"]) {
      getProjectElevation.mockResolvedValue(stateOf(kind));
      expect(boxesIn(await AdminEditPage({ params, searchParams }))).toHaveLength(1);
    }
  });

  it("leaves it out for a villa, a plot or a project without a kind", async () => {
    for (const kind of ["villa", "plot", null]) {
      getProjectElevation.mockResolvedValue(stateOf(kind));
      expect(boxesIn(await AdminEditPage({ params, searchParams }))).toHaveLength(0);
    }
  });

  it("does not read or show it while FLAG_EXPLORE_3D is off", async () => {
    flags.explore3d = false;
    const page = await AdminEditPage({ params, searchParams });
    expect(getProjectElevation).not.toHaveBeenCalled();
    expect(boxesIn(page)).toHaveLength(0);
  });

  it("leaves it out when the description could not be read", async () => {
    getProjectElevation.mockResolvedValue(null);
    expect(boxesIn(await AdminEditPage({ params, searchParams }))).toHaveLength(0);
  });

  it("is never on the builder's edit page", async () => {
    getProjectElevation.mockResolvedValue(stateOf("apartment"));
    const page = await BuilderEditPage({ params, searchParams: Promise.resolve({}) });
    expect(boxesIn(page)).toHaveLength(0);
    expect(getProjectElevation).not.toHaveBeenCalled();
  });
});
