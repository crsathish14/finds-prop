// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  list: { status: "ok", projects: [] } as
    { status: "ok"; projects: Record<string, unknown>[] } | { status: "failed" },
  region: {} as { name?: string },
  connection: vi.fn(async () => undefined),
  wallHref: null as string | null,
  reads: vi.fn(),
  kindReads: vi.fn(),
  featuredArgs: vi.fn(),
}));

vi.mock("@/features/login-wall", () => ({
  isSignedOut: async () => state.wallHref !== null,
  loginWallMetadata: () => ({
    title: "loginWall.metaTitle",
    robots: { index: false, follow: false },
  }),
  LoginWallScreen: (props: { kind: string; siteKey?: string }) => (
    <div data-testid="wall" data-kind={props.kind} data-site-key={props.siteKey ?? ""} />
  ),
}));

vi.mock("next/server", () => ({ connection: state.connection }));
vi.mock("@/features/cities", () => ({
  getSelectedCity: async () => ({ key: "chennai", name: "Chennai", count: 0 }),
}));
vi.mock("@/features/site", () => ({
  // The search link block has its own tests (ADR-268).
  SearchLinks: () => null,
  getTranslate: async () => (key: string) => key,
  getSiteSettings: async () => ({ region: state.region }),
}));
vi.mock("@/lib/public-env", () => ({
  publicEnv: { NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co" },
}));
vi.mock("@/features/sponsored", () => ({
  getFeaturedProject: async (args: unknown) => {
    state.featuredArgs(args);
    return null;
  },
  trackSponsorEvent: async () => undefined,
}));
vi.mock("@/features/projects", async () => ({
  // The rules are the real, pure ones; only the reads and the client islands are stand-ins.
  ...(await import("@/features/projects/filter-schemas")),
  ...(await import("@/features/projects/filter-projects")),
  getProjects: async () => {
    state.reads();
    return state.list;
  },
  getProjectKinds: async () => {
    state.kindReads();
    return new Map();
  },
  ProjectsNavigationProvider: (props: { children: ReactNode }) => <>{props.children}</>,
  ProjectsRail: (props: { choices: { builders: { id: string; name: string }[] } }) => (
    <div
      data-testid="rail"
      data-builders={props.choices.builders.map((builder) => builder.name).join("|")}
    />
  ),
  ProjectsToolbar: (props: { count: number }) => (
    <div data-testid="toolbar" data-count={props.count} />
  ),
  ProjectsNoMatch: () => <div data-testid="no-match" />,
  PROJECTS_PATH: "/projects",
  toProjectCard: (project: { slug: string; name: string }) => ({
    href: `/projects/${project.slug}`,
    name: project.name,
    locality: "OMR",
    city: "",
  }),
  ProjectsScreen: (props: {
    status: string;
    regionName?: string;
    browseHref: string;
    cards: ReactNode[];
    rail?: ReactNode;
    toolbar?: ReactNode;
    noMatch?: ReactNode;
  }) => (
    <div
      data-testid="screen"
      data-filters={String(props.rail !== undefined)}
      data-no-match={String(props.noMatch !== undefined)}
      data-status={props.status}
      data-region={props.regionName ?? ""}
      data-browse={props.browseHref}
      data-count={props.cards.length}
    >
      {props.rail}
      {props.toolbar}
      {props.cards}
      {props.noMatch}
    </div>
  ),
}));
vi.mock("@/components/domain/project-card", () => ({
  ProjectCard: (props: { project: { name: string }; priority?: boolean }) => (
    <article data-priority={String(props.priority)}>{props.project.name}</article>
  ),
}));

const { default: ProjectsPage, generateMetadata } = await import("../(public)/projects/page");

beforeEach(() => {
  state.list = { status: "ok", projects: [] };
  state.region = {};
  state.connection.mockClear();
  state.wallHref = null;
  state.reads.mockClear();
  state.kindReads.mockClear();
  state.featuredArgs.mockClear();
});

const NOTHING_ASKED = { searchParams: Promise.resolve({}) };
const asking = (query: Record<string, string>) => ({ searchParams: Promise.resolve(query) });

describe("the projects page for a visitor who is not signed in (login wall)", () => {
  it("draws the wall, with the sign-in inside it, and reads no project", async () => {
    state.wallHref = "signed-out";
    render(await ProjectsPage(NOTHING_ASKED));
    expect(screen.getByTestId("wall")).toHaveAttribute("data-kind", "projects");
    expect(screen.queryByTestId("screen")).toBeNull();
    expect(state.reads).not.toHaveBeenCalled();
  });

  it("has one generic title and is not indexed", async () => {
    state.wallHref = "signed-out";
    const metadata = await generateMetadata();
    expect(metadata.title).toBe("loginWall.metaTitle");
    expect(metadata.robots).toEqual({ index: false, follow: false });
    expect(metadata.alternates).toBeUndefined();
  });
});

describe("the projects page (S4-T09)", () => {
  it("waits for the request, so a failed read is never baked into the page", async () => {
    render(await ProjectsPage(NOTHING_ASKED));
    expect(state.connection).toHaveBeenCalledTimes(1);
  });

  it("gives the screen the region name and the way to the homes", async () => {
    state.region = { name: "Chennai" };
    render(await ProjectsPage(NOTHING_ASKED));
    const screenNode = screen.getByTestId("screen");
    expect(screenNode).toHaveAttribute("data-region", "Chennai");
    expect(screenNode).toHaveAttribute("data-browse", "/resale-and-rent");
    expect(screenNode).toHaveAttribute("data-status", "ok");
    expect(screenNode).toHaveAttribute("data-count", "0");
  });

  it("makes a card for each project", async () => {
    state.list = {
      status: "ok",
      projects: [
        {
          slug: "a-one",
          name: "A One",
          developerName: "Aaa",
          builderId: "aaa",
          locality: "OMR",
          bhkOptions: [2],
          status: "new_launch",
        },
        {
          slug: "b-two",
          name: "B Two",
          developerName: "Bbb",
          builderId: "bbb",
          locality: "Porur",
          bhkOptions: [3],
          status: "ready_to_move",
        },
      ],
    };
    render(await ProjectsPage(NOTHING_ASKED));
    expect(screen.getByTestId("screen")).toHaveAttribute("data-count", "2");
  });

  it("passes a failed read on as failed, with no cards", async () => {
    state.list = { status: "failed" };
    render(await ProjectsPage(NOTHING_ASKED));
    const screenNode = screen.getByTestId("screen");
    expect(screenNode).toHaveAttribute("data-status", "failed");
    expect(screenNode).toHaveAttribute("data-count", "0");
  });

  it("titles and describes the page from the words, with its canonical address", async () => {
    const metadata = await generateMetadata();
    expect(metadata.title).toBe("projects.list.metaTitle");
    expect(metadata.description).toBe("projects.list.metaDescription");
    expect(metadata.alternates?.canonical).toBe("/projects");
    expect(metadata.openGraph).toMatchObject({
      url: "/projects",
      images: [{ url: "/share-image.png" }],
    });
  });
});

describe("the projects page filters (WEB-BL-019)", () => {
  const PROJECTS = [
    {
      slug: "a-one",
      name: "A One",
      developerName: "Aaa",
      builderId: "aaa",
      locality: "OMR",
      bhkOptions: [2],
      status: "new_launch",
    },
    {
      slug: "b-two",
      name: "B Two",
      developerName: "Bbb",
      builderId: "bbb",
      locality: "Porur",
      bhkOptions: [3],
      status: "ready_to_move",
    },
    {
      slug: "c-three",
      name: "C Three",
      developerName: "Ccc",
      builderId: "ccc",
      locality: "Porur",
      bhkOptions: [2],
      status: "ready_to_move",
    },
  ];

  it("shows the filters when the city has projects, with the builders that have projects", async () => {
    state.list = { status: "ok", projects: PROJECTS };
    render(await ProjectsPage(NOTHING_ASKED));
    expect(screen.getByTestId("screen")).toHaveAttribute("data-filters", "true");
    expect(screen.getByTestId("rail")).toHaveAttribute("data-builders", "Aaa|Bbb|Ccc");
    expect(screen.getByTestId("toolbar")).toHaveAttribute("data-count", "3");
  });

  it("narrows the list by what the address holds", async () => {
    state.list = { status: "ok", projects: PROJECTS };
    render(await ProjectsPage(asking({ status: "ready_to_move", bhk: "2" })));
    expect(screen.getByTestId("screen")).toHaveAttribute("data-count", "1");
    expect(screen.getByTestId("toolbar")).toHaveAttribute("data-count", "1");
    expect(screen.getByText("C Three")).toBeInTheDocument();
  });

  it("ignores a value that does not fit", async () => {
    state.list = { status: "ok", projects: PROJECTS };
    render(await ProjectsPage(asking({ status: "sold_out", bhk: "9", sort: "random" })));
    expect(screen.getByTestId("screen")).toHaveAttribute("data-count", "3");
  });

  it("offers the no-match state, not coming soon, when the filters leave nothing", async () => {
    state.list = { status: "ok", projects: PROJECTS };
    render(await ProjectsPage(asking({ bhk: "4" })));
    const screenNode = screen.getByTestId("screen");
    expect(screenNode).toHaveAttribute("data-count", "0");
    expect(screenNode).toHaveAttribute("data-no-match", "true");
    expect(screenNode).toHaveAttribute("data-filters", "true");
  });

  it("keeps coming soon for a city with no projects: no filters at all", async () => {
    render(await ProjectsPage(asking({ bhk: "2" })));
    const screenNode = screen.getByTestId("screen");
    expect(screenNode).toHaveAttribute("data-filters", "false");
    expect(screenNode).toHaveAttribute("data-no-match", "false");
  });

  it("reads the kinds only when a filter or the sort needs them", async () => {
    state.list = { status: "ok", projects: PROJECTS };
    render(await ProjectsPage(asking({ status: "new_launch" })));
    expect(state.kindReads).not.toHaveBeenCalled();
    render(await ProjectsPage(asking({ sort: "newest" })));
    expect(state.kindReads).toHaveBeenCalledTimes(1);
  });

  it("gives the chosen area to the sponsored card, which shows after six results", async () => {
    state.list = {
      status: "ok",
      projects: Array.from({ length: 7 }, (_, index) => ({
        slug: `p-${index}`,
        name: `P ${index}`,
        developerName: "Dev",
        locality: "Porur",
        bhkOptions: [2],
        status: null,
      })),
    };
    render(await ProjectsPage(asking({ locality: "Porur" })));
    // New projects only (ADR-277).
    expect(state.featuredArgs).toHaveBeenCalledWith({
      cityKey: "chennai",
      area: "Porur",
      market: "new",
    });
  });
});
