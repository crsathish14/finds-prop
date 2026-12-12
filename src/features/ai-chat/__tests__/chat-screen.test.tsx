import { isValidElement, type ReactElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const reads = vi.hoisted(() => ({
  session: vi.fn(),
  strip: vi.fn(),
  homeIsOpen: vi.fn(),
  projectIsOpen: vi.fn(),
  openHomeIds: vi.fn(),
}));

vi.mock("@/server/auth/get-session-view", () => ({ getSessionView: reads.session }));
vi.mock("@/features/site", () => ({
  getSiteSettings: async () => ({ disclaimers: { aiSearch: "" } }),
}));
vi.mock("@/features/compare", () => ({
  CompareCardToggle: () => null,
  CompareChatBar: () => null,
  COMPARE_MIN: 2,
  COMPARE_MAX: 3,
}));
vi.mock("@/features/saved", () => ({
  SaveHomeButton: () => null,
  SaveProjectButton: () => null,
  SavedSync: () => null,
}));
vi.mock("@/features/projects", () => ({
  isProjectSlug: (slug: string) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) && slug.length >= 2,
}));
vi.mock("../context/reads", () => ({
  realContextReads: {
    homeIsOpen: reads.homeIsOpen,
    projectIsOpen: reads.projectIsOpen,
    openHomeIds: reads.openHomeIds,
  },
}));
vi.mock("../chat-cards", () => ({ readContextStrip: reads.strip }));
vi.mock("../chat/chat.client", () => ({ ChatIsland: () => null }));
vi.mock("../state/chat-owner", () => ({
  chatOwnerTag: (id: string | null) => (id === null ? "guest" : "account"),
}));
vi.mock("@/server/logger", () => ({ logger: { error: vi.fn() } }));

const { AiChatScreen } = await import("../chat-screen");

const PROJECT_STRIP = {
  kind: "project",
  project: { href: "/projects/kadal-vista", name: "Kadal Vista" },
} as const;

type IslandProps = { context: unknown; strip: unknown };

async function islandFor(params: Record<string, string>): Promise<IslandProps> {
  const element: unknown = await AiChatScreen({ searchParams: Promise.resolve(params) });
  if (!isValidElement(element)) throw new Error("The screen drew no island");
  return (element as ReactElement<IslandProps>).props;
}

beforeEach(() => {
  reads.session.mockReset();
  reads.strip.mockReset();
  reads.homeIsOpen.mockResolvedValue(true);
  reads.projectIsOpen.mockResolvedValue(true);
  reads.openHomeIds.mockImplementation(async (ids: readonly string[]) => ids);
  reads.strip.mockImplementation(async (context: { project?: string } | null) =>
    context?.project === undefined ? null : PROJECT_STRIP,
  );
});

describe("the chat page's context and strip (ASK_ABOUT plan, PR 2)", () => {
  it("gives a guest no project, by the endpoint's rule, so there is no strip and no question", async () => {
    reads.session.mockResolvedValue(null);
    const props = await islandFor({ project: "kadal-vista" });
    expect(props.context).toBeNull();
    expect(props.strip).toBeNull();
    expect(reads.projectIsOpen).not.toHaveBeenCalledWith("kadal-vista");
  });

  it("gives a signed-in visitor the project and its strip", async () => {
    reads.session.mockResolvedValue({ userId: "00000000-0000-4000-8000-000000000001" });
    const props = await islandFor({ project: "kadal-vista" });
    expect(props.context).toEqual({ project: "kadal-vista" });
    expect(props.strip).toEqual(PROJECT_STRIP);
  });

  it("shows no strip, and no error, when the strip's read fails", async () => {
    reads.session.mockResolvedValue({ userId: "00000000-0000-4000-8000-000000000001" });
    reads.strip.mockRejectedValue(new Error("The read failed"));
    const props = await islandFor({ project: "kadal-vista" });
    expect(props.context).toEqual({ project: "kadal-vista" });
    expect(props.strip).toBeNull();
  });

  it("shows no strip for a home that is not listed any more", async () => {
    reads.session.mockResolvedValue(null);
    reads.homeIsOpen.mockResolvedValue(false);
    const props = await islandFor({ home: "k3x9a2bd" });
    expect(props.context).toBeNull();
    expect(props.strip).toBeNull();
  });
});
