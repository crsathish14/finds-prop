import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ read: vi.fn(), metadata: vi.fn() }));

vi.mock("@/features/legal", () => ({
  LegalPage: () => null,
  getLegalDocument: mocks.read,
  legalMetadata: mocks.metadata,
}));
vi.mock("@/features/site", () => ({ getTranslate: async () => (key: string) => key }));

const privacy = await import("../privacy/page");
const terms = await import("../terms/page");
const refund = await import("../refund-policy/page");
const cookies = await import("../cookies/page");

type Drawn = { props: Record<string, unknown> };
// The cookies page may add the analytics choice after the text (ADR-230), so the first child is the text.
type Child = { props: { children: Drawn | [Drawn, ...unknown[]] } };
const firstChild = (element: Child): Drawn => {
  const { children } = element.props;
  return Array.isArray(children) ? children[0] : children;
};
const DOCUMENT = { kind: "privacy", draft: false, summary: "Published.", sections: [] };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.read.mockResolvedValue(DOCUMENT);
  mocks.metadata.mockReturnValue({ title: "A title" });
});

describe("UT-public-legal-pages: the three legal pages read what the admin published (ADR-151, part D)", () => {
  it.each([
    ["privacy", privacy],
    ["terms", terms],
    ["refund", refund],
    ["cookies", cookies],
  ] as const)("the %s page draws the text it read", async (kind, page) => {
    const element = (await page.default()) as unknown as Child;
    expect(mocks.read).toHaveBeenCalledWith(kind);
    expect(firstChild(element).props).toMatchObject({ kind, document: DOCUMENT });
  });

  it.each([
    ["privacy", privacy],
    ["terms", terms],
    ["refund", refund],
    ["cookies", cookies],
  ] as const)("the %s page decides whether to index from the same text", async (kind, page) => {
    await page.generateMetadata();
    expect(mocks.read).toHaveBeenCalledWith(kind);
    expect(mocks.metadata).toHaveBeenCalledWith(kind, expect.any(Function), DOCUMENT);
  });
});
