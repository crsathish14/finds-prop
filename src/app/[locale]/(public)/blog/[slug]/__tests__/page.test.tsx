import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  require: vi.fn(),
  moduleOn: vi.fn(),
  city: vi.fn(),
  postLink: vi.fn(),
  article: vi.fn(),
  related: vi.fn(),
  alsoRead: vi.fn(),
  metadata: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
}));

vi.mock("next/navigation", () => ({ notFound: mocks.notFound }));
vi.mock("@/features/site", () => ({
  requireContentModule: mocks.require,
  getContentModuleOn: mocks.moduleOn,
  getPostPropertyLink: mocks.postLink,
  getTranslate: async () => (key: string) => key,
  // The search link block has its own tests (ADR-268).
  SearchLinks: () => null,
}));
vi.mock("@/features/cities", () => ({ getCityByKey: mocks.city }));
vi.mock("@/features/seo", () => ({ siteOrigin: () => "https://findsprop.test" }));
vi.mock("@/features/blog", () => ({
  BlogArticleScreen: () => null,
  blogArticleMetadata: mocks.metadata,
  blogImageUrl: "the image address",
  getBlogArticle: mocks.article,
  getRelatedPosts: mocks.related,
  getAlsoReadTargets: mocks.alsoRead,
  parseBlogSlug: (value: string) => (/^[a-z0-9-]+$/.test(value) ? value : null),
}));

const { default: ArticlePage, generateMetadata } = await import("../page");

// The page is the main landmark followed by the search link block (ADR-268); the screen is the main's only child.
type Element = {
  props: { children: [{ props: { children: { props: Record<string, unknown> } } }, unknown] };
};
const params = (slug: string) => ({ params: Promise.resolve({ slug }) });
const ARTICLE = { slug: "stamp-duty", title: "Stamp duty", body: [] };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.require.mockResolvedValue(undefined);
  mocks.moduleOn.mockResolvedValue(true);
  mocks.article.mockResolvedValue(ARTICLE);
  mocks.related.mockResolvedValue([{ slug: "other" }]);
  mocks.alsoRead.mockResolvedValue({});
  mocks.city.mockResolvedValue({ key: "chennai", name: "Chennai" });
  mocks.postLink.mockResolvedValue({ label: "Post property", href: "/post-property" });
});

describe("the public /blog/[slug] page (ADR-143, ADR-144)", () => {
  it("answers not-found without reading anything when the Blog module is off", async () => {
    mocks.require.mockRejectedValue(new Error("NEXT_NOT_FOUND"));
    await expect(ArticlePage(params("stamp-duty"))).rejects.toThrow("NEXT_NOT_FOUND");
    expect(mocks.require).toHaveBeenCalledWith("blog");
    expect(mocks.article).not.toHaveBeenCalled();
  });

  it("is not found for an address that is not a slug, without reading", async () => {
    await expect(ArticlePage(params("Not A Slug!"))).rejects.toThrow("NEXT_NOT_FOUND");
    expect(mocks.article).not.toHaveBeenCalled();
  });

  it("is not found for an article the public read does not give (a draft, an archived one, one in the Trash)", async () => {
    mocks.article.mockResolvedValue(null);
    await expect(ArticlePage(params("a-draft"))).rejects.toThrow("NEXT_NOT_FOUND");
    expect(mocks.related).not.toHaveBeenCalled();
  });

  it("hands the screen the article, its related articles, the picture address and the site's origin", async () => {
    const element = (await ArticlePage(params("stamp-duty"))) as unknown as Element;
    expect(mocks.article).toHaveBeenCalledWith("stamp-duty");
    expect(mocks.related).toHaveBeenCalledWith(ARTICLE);
    expect(element.props.children[0].props.children.props).toEqual({
      article: ARTICLE,
      related: [{ slug: "other" }],
      imageUrl: "the image address",
      origin: "https://findsprop.test",
      city: null,
      postPropertyHref: "/post-property",
      alsoRead: {},
    });
    // No city on the article: the city table is not asked.
    expect(mocks.city).not.toHaveBeenCalled();
  });

  it("hands the screen the article's city, and no Post property address when the header has no button (ADR-264)", async () => {
    mocks.article.mockResolvedValue({ ...ARTICLE, cityKey: "chennai" });
    mocks.postLink.mockResolvedValue(undefined);
    const element = (await ArticlePage(params("stamp-duty"))) as unknown as Element;
    expect(mocks.city).toHaveBeenCalledWith("chennai");
    expect(element.props.children[0].props.children.props).toMatchObject({
      city: { key: "chennai", name: "Chennai" },
      postPropertyHref: null,
    });
  });

  it("asks for the articles behind the Also read blocks and hands them to the screen (ADR-266)", async () => {
    const other = "00000000-0000-4000-8000-0000000000a1";
    mocks.article.mockResolvedValue({
      ...ARTICLE,
      body: [
        { type: "paragraph", text: "x" },
        { type: "also_read", post_id: other },
      ],
    });
    mocks.alsoRead.mockResolvedValue({ [other]: { title: "Other", slug: "other" } });
    const element = (await ArticlePage(params("stamp-duty"))) as unknown as Element;
    expect(mocks.alsoRead).toHaveBeenCalledWith([other]);
    expect(element.props.children[0].props.children.props).toMatchObject({
      alsoRead: { [other]: { title: "Other", slug: "other" } },
    });
  });

  it("makes the metadata from the article, and only a title for one that is not there", async () => {
    mocks.metadata.mockReturnValue({ title: "the title" });
    expect(await generateMetadata(params("stamp-duty"))).toEqual({ title: "the title" });
    expect(mocks.metadata).toHaveBeenCalledWith(expect.any(Function), ARTICLE);
    mocks.article.mockResolvedValue(null);
    expect(await generateMetadata(params("gone"))).toEqual({ title: "notFound.title" });
    expect(await generateMetadata(params("Not A Slug!"))).toEqual({ title: "notFound.title" });
  });

  it("gives a hidden Blog module's article no metadata of its own, and does not even read it", async () => {
    mocks.moduleOn.mockResolvedValue(false);
    expect(await generateMetadata(params("stamp-duty"))).toEqual({ title: "notFound.title" });
    expect(mocks.moduleOn).toHaveBeenCalledWith("blog");
    expect(mocks.article).not.toHaveBeenCalled();
    expect(mocks.metadata).not.toHaveBeenCalled();
  });
});
