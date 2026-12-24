// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactElement } from "react";
import { describe, expect, it } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import en from "@/i18n/messages/en.json";
import { PaginationBar, visiblePages } from "@/components/patterns/pagination-bar";
import { renderWithMessages } from "../../../../tests/render-intl";
import { BlogArticleCard, BlogArticleCardSkeleton } from "../blog-article-card";
import { BlogArticleHeader } from "../blog-article-header";
import { BlogBlocks, blogSectionsOf, type BlogBlock } from "../blog-blocks";
import { BlogContents } from "../blog-contents";
import { BlogCategoryChips, BlogSearchBox, BlogTagList } from "../blog-filters";
import { BlogHomesCard, BlogPostPropertyCard } from "../blog-rail-cards";
import { BlogRelatedPosts } from "../blog-related-posts";

/** What the app layout provides, for `rerender` (which renders without the provider that `renderWithMessages` adds). */
function inApp(ui: ReactElement) {
  return (
    <NextIntlClientProvider locale="en" messages={en}>
      <TooltipProvider>{ui}</TooltipProvider>
    </NextIntlClientProvider>
  );
}

const imageUrl = (path: string) => `/pictures/${path}.svg`;

const BLOCKS: BlogBlock[] = [
  { type: "heading", level: 2, text: "Section" },
  { type: "heading", level: 3, text: "Sub-section" },
  { type: "paragraph", text: "First line.\nSecond line." },
  { type: "list", ordered: false, items: ["One", "Two"] },
  { type: "list", ordered: true, items: ["First", "Second"] },
  { type: "quote", text: "Quoted words.", cite: "Someone" },
  { type: "image", path: "home-a", alt: "A bright flat", caption: "The flat" },
];

describe("BlogBlocks: the body of an article (ADR-144)", () => {
  it("draws each kind of block as its own element, with the heading levels the page's outline needs", () => {
    renderWithMessages(<BlogBlocks blocks={BLOCKS} imageUrl={imageUrl} />);
    expect(screen.getByRole("heading", { level: 2, name: "Section" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 3, name: "Sub-section" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { level: 1 })).not.toBeInTheDocument();
    const lists = screen.getAllByRole("list");
    expect(lists.map((list) => list.tagName)).toEqual(["UL", "OL"]);
    expect(within(lists[1] as HTMLElement).getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByText("Quoted words.").closest("blockquote")).not.toBeNull();
    expect(screen.getByText("Someone").tagName).toBe("CITE");
    expect(screen.getByText("The flat").tagName).toBe("FIGCAPTION");
  });

  it("gives a picture the description as its alt text", () => {
    renderWithMessages(<BlogBlocks blocks={BLOCKS} imageUrl={imageUrl} />);
    expect(screen.getByAltText("A bright flat")).toBeInTheDocument();
  });

  it("shows markup typed into a block as plain text and never as elements", () => {
    const { container } = renderWithMessages(
      <BlogBlocks
        imageUrl={imageUrl}
        blocks={[
          { type: "paragraph", text: "<b>bold</b> <script>alert(1)</script>" },
          { type: "list", ordered: false, items: ["<img src=x onerror=alert(1)>"] },
          { type: "quote", text: "<a href='https://example.test'>link</a>" },
        ]}
      />,
    );
    expect(container.querySelector("script, b, a, img")).toBeNull();
    expect(screen.getByText("<b>bold</b> <script>alert(1)</script>")).toBeInTheDocument();
    expect(screen.getByText("<img src=x onerror=alert(1)>")).toBeInTheDocument();
  });

  it("draws an https link as a safe anchor that opens in a new tab and says so", () => {
    renderWithMessages(
      <BlogBlocks
        imageUrl={imageUrl}
        blocks={[
          {
            type: "paragraph",
            text: "Read [the RERA site](https://rera.example.test/a?b=1) first.",
          },
        ]}
      />,
    );
    const anchor = screen.getByRole("link", { name: /the RERA site/ });
    expect(anchor).toHaveAttribute("href", "https://rera.example.test/a?b=1");
    expect(anchor).toHaveAttribute("target", "_blank");
    expect(anchor).toHaveAttribute("rel", "noopener noreferrer nofollow ugc");
    expect(anchor).toHaveTextContent("the RERA site (opens in a new tab)");
    expect(screen.getByText(/Read/).textContent).toContain("first.");
  });

  it("draws a path of the site as the site's own link, in the same tab, in a list item and a quote too", () => {
    renderWithMessages(
      <BlogBlocks
        imageUrl={imageUrl}
        blocks={[
          { type: "list", ordered: false, items: ["See [all homes](/resale-and-rent)"] },
          { type: "quote", text: "Start at [the blog](/blog)." },
        ]}
      />,
    );
    for (const [name, href] of [
      ["all homes", "/resale-and-rent"],
      ["the blog", "/blog"],
    ] as const) {
      const anchor = screen.getByRole("link", { name });
      expect(anchor).toHaveAttribute("href", href);
      expect(anchor).not.toHaveAttribute("target");
      expect(anchor).not.toHaveAttribute("rel", expect.stringContaining("nofollow"));
    }
  });

  it("keeps a refused address, a heading's link-shaped text and a credit as plain text", () => {
    const { container } = renderWithMessages(
      <BlogBlocks
        imageUrl={imageUrl}
        blocks={[
          { type: "heading", level: 2, text: "[Heading](https://example.test)" },
          {
            type: "paragraph",
            text: "[a](javascript:alert(1)) [b](http://example.test) [c](//evil.test) [d](below)",
          },
          { type: "quote", text: "Words.", cite: "[Name](https://example.test)" },
        ]}
      />,
    );
    expect(container.querySelector("a")).toBeNull();
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent(
      "[Heading](https://example.test)",
    );
    expect(screen.getByText(/javascript:alert\(1\)/)).toBeInTheDocument();
  });

  it("leaves out a block of a kind it does not know, and draws nothing for an empty body", () => {
    const { container } = renderWithMessages(
      <BlogBlocks
        imageUrl={imageUrl}
        blocks={[{ type: "html", text: "<b>x</b>" } as unknown as BlogBlock]}
      />,
    );
    expect(container.querySelector("[data-slot='blog-blocks']")?.children).toHaveLength(0);
  });
});

const CARD = {
  href: "/blog/guide",
  title: "A guide",
  excerpt: "A short summary.",
  cover: { src: "/pictures/home-a.svg", alt: "A bright flat" },
  category: "Buying guide",
  authorName: "Asha Rao",
  publishedAt: "2026-03-01T10:00:00+05:30",
  readMinutes: 6,
};

describe("BlogArticleCard", () => {
  it("makes the title the card's one link and shows the facts", () => {
    renderWithMessages(<BlogArticleCard article={CARD} />);
    expect(screen.getByRole("link", { name: "A guide" })).toHaveAttribute("href", "/blog/guide");
    expect(screen.getAllByRole("link")).toHaveLength(1);
    expect(screen.getByText("Buying guide")).toBeInTheDocument();
    expect(screen.getByText("By Asha Rao")).toBeInTheDocument();
    expect(screen.getByText("6 min read")).toBeInTheDocument();
    expect(screen.getByText("1 Mar 2026").tagName).toBe("TIME");
  });

  it("marks searched words in a snippet with a mark element and keeps the rest as text", () => {
    const { container } = renderWithMessages(
      <BlogArticleCard
        article={{ ...CARD, snippet: "what you pay: the [[registration]] charges <b>x</b>" }}
      />,
    );
    expect(container.querySelector("mark")?.textContent).toBe("registration");
    expect(container.querySelector("b")).toBeNull();
    expect(screen.queryByText("A short summary.")).not.toBeInTheDocument();
  });

  it("leaves out facts it was not given, and draws the tile when there is no cover", () => {
    const { container } = renderWithMessages(
      <BlogArticleCard article={{ href: "/blog/x", title: "Only a title" }} />,
    );
    expect(container.querySelector("time")).toBeNull();
    expect(container.querySelector("[data-slot='card-cover-fallback']")).not.toBeNull();
    expect(screen.queryByText(/min read/)).not.toBeInTheDocument();
  });

  it("has a loading shape that is hidden from screen readers", () => {
    const { container } = renderWithMessages(<BlogArticleCardSkeleton />);
    expect(container.querySelector("[aria-hidden='true']")).not.toBeNull();
  });
});

describe("BlogArticleHeader", () => {
  it("has the page's only level-1 heading, a category link and the meta line", () => {
    renderWithMessages(
      <BlogArticleHeader
        title="A guide"
        excerpt="A summary."
        category={{ name: "Buying guide", href: "/blog?category=buying" }}
        authorName="Asha Rao"
        publishedAt="2026-03-01T10:00:00+05:30"
        readMinutes={6}
        cover={{ src: "/pictures/home-a.svg", alt: "A bright flat" }}
      />,
    );
    expect(screen.getByRole("heading", { level: 1, name: "A guide" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Buying guide" })).toHaveAttribute(
      "href",
      "/blog?category=buying",
    );
    expect(screen.getByText("By Asha Rao")).toBeInTheDocument();
    expect(screen.getByText("1 March 2026").tagName).toBe("TIME");
    expect(screen.getByAltText("A bright flat")).toBeInTheDocument();
  });

  it("can draw its title as a level-2 heading for a page that has its own level-1", () => {
    renderWithMessages(
      <BlogArticleHeader title="Market note" authorName="Asha Rao" headingLevel="h2" />,
    );
    expect(screen.getByRole("heading", { level: 2, name: "Market note" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { level: 1 })).not.toBeInTheDocument();
  });

  it("is only a title and an author when nothing else is given", () => {
    const { container } = renderWithMessages(
      <BlogArticleHeader title="Market note" authorName="Asha Rao" />,
    );
    expect(container.querySelector("time, img, a")).toBeNull();
  });
});

describe("BlogArticleHeader: updated date, share slot and fill", () => {
  it("says Updated only when the change is a day or more after publishing", () => {
    const { rerender } = renderWithMessages(
      <BlogArticleHeader
        title="A guide"
        authorName="Asha Rao"
        publishedAt="2026-03-01T10:00:00+05:30"
        updatedAt="2026-03-01T18:00:00+05:30"
      />,
    );
    expect(screen.queryByText(/^Updated /)).not.toBeInTheDocument();
    rerender(
      inApp(
        <BlogArticleHeader
          title="A guide"
          authorName="Asha Rao"
          publishedAt="2026-03-01T10:00:00+05:30"
          updatedAt="2026-03-02T10:00:00+05:30"
        />,
      ),
    );
    expect(screen.getByText("Updated 2 March 2026").tagName).toBe("TIME");
  });

  it("draws a share slot under the meta line, and fills its column when asked", () => {
    const { container } = renderWithMessages(
      <BlogArticleHeader
        title="A guide"
        authorName="Asha Rao"
        share={<p>Share row</p>}
        fill
        cover={{ src: "/pictures/home-a.svg", alt: "A flat" }}
      />,
    );
    expect(screen.getByText("Share row")).toBeInTheDocument();
    expect(container.querySelector(".max-w-prose")).toBeNull();
  });
});

describe("BlogBlocks section ids and BlogContents", () => {
  const blocks: BlogBlock[] = [
    { type: "heading", level: 2, text: "Same" },
    { type: "heading", level: 3, text: "Below" },
    { type: "heading", level: 2, text: "Same" },
  ];

  it("numbers the level-2 headings, not the level-3 ones, even when titles repeat", () => {
    expect(blogSectionsOf(blocks)).toEqual([
      { id: "section-1", text: "Same" },
      { id: "section-2", text: "Same" },
    ]);
    renderWithMessages(<BlogBlocks blocks={blocks} imageUrl={imageUrl} />);
    expect(screen.getAllByRole("heading", { level: 2 }).map((one) => one.id)).toEqual([
      "section-1",
      "section-2",
    ]);
    expect(screen.getByRole("heading", { level: 3 })).not.toHaveAttribute("id");
  });

  it("is an open list in the rail, and a closed disclosure when collapsible", () => {
    const sections = blogSectionsOf(blocks);
    const { unmount } = renderWithMessages(
      <BlogContents sections={sections} title="In this article" variant="rail" />,
    );
    const rail = screen.getByRole("navigation", { name: "In this article" });
    expect(within(rail).getAllByRole("link")).toHaveLength(2);
    expect(rail.querySelector("details")).toBeNull();
    unmount();
    renderWithMessages(
      <BlogContents sections={sections} title="In this article" variant="collapsible" />,
    );
    const collapsible = screen.getByRole("navigation", { name: "In this article" });
    expect(collapsible.querySelector("details")).not.toHaveAttribute("open");
  });
});

describe("BlogRelatedPosts", () => {
  it("draws up to three cards under a Read next heading, and nothing with none", () => {
    const four = [1, 2, 3, 4].map((number) => ({
      ...CARD,
      href: `/blog/${number}`,
      title: `Article ${number}`,
    }));
    const { container, rerender } = renderWithMessages(
      <BlogRelatedPosts articles={four} allHref="/blog" />,
    );
    expect(screen.getByRole("heading", { level: 2, name: "Read next" })).toBeInTheDocument();
    expect(screen.getAllByRole("article")).toHaveLength(3);
    rerender(inApp(<BlogRelatedPosts articles={[]} allHref="/blog" />));
    expect(container.querySelector("[data-slot='blog-related-posts']")).toBeNull();
  });
});

describe("BlogSearchBox, BlogCategoryChips and BlogTagList", () => {
  it("is a search landmark with a labelled box that keeps the other filters and the words typed", () => {
    renderWithMessages(
      <BlogSearchBox
        action="/blog"
        query="stamp duty"
        hidden={[{ name: "category", value: "buying" }]}
      />,
    );
    const form = screen.getByRole("search");
    expect(form).toHaveAttribute("action", "/blog");
    expect(form).toHaveAttribute("method", "get");
    expect(screen.getByLabelText("Search articles")).toHaveValue("stamp duty");
    expect(form.querySelector("input[type='hidden'][name='category']")).toHaveAttribute(
      "value",
      "buying",
    );
    expect(screen.getByRole("button", { name: "Search" })).toHaveAttribute("type", "submit");
  });

  it("marks the current category with aria-current and a tick, and All when none is chosen", () => {
    const categories = [
      { slug: "buying", name: "Buying guide", href: "/blog?category=buying" },
      { slug: "renting", name: "Renting", href: "/blog?category=renting" },
    ];
    const { rerender } = renderWithMessages(
      <BlogCategoryChips categories={categories} allHref="/blog" />,
    );
    expect(screen.getByRole("link", { name: "All" })).toHaveAttribute("aria-current", "true");
    expect(screen.getByRole("link", { name: "Renting" })).not.toHaveAttribute("aria-current");
    rerender(
      inApp(<BlogCategoryChips categories={categories} current="renting" allHref="/blog" />),
    );
    expect(screen.getByRole("link", { name: "Renting" })).toHaveAttribute("aria-current", "true");
    expect(screen.getByRole("link", { name: "All" })).not.toHaveAttribute("aria-current");
  });

  it("draws nothing for no categories and no tags, and offers to clear a chosen tag", () => {
    const { container, rerender } = renderWithMessages(
      <BlogCategoryChips categories={[]} allHref="/blog" />,
    );
    expect(container).toBeEmptyDOMElement();
    rerender(inApp(<BlogTagList tags={[]} clearHref="/blog" />));
    expect(container.querySelector("nav")).toBeNull();
    rerender(
      inApp(
        <BlogTagList
          tags={[{ tag: "chennai", href: "/blog?tag=chennai" }]}
          current="chennai"
          clearHref="/blog"
        />,
      ),
    );
    expect(screen.getByRole("link", { name: "#chennai" })).toHaveAttribute("aria-current", "true");
    expect(screen.getByRole("link", { name: "Clear tag" })).toHaveAttribute("href", "/blog");
  });
});

describe("PaginationBar", () => {
  const hrefFor = (page: number) => (page === 1 ? "/blog" : `/blog?page=${page}`);

  it("shows at most seven entries with gaps, and always the first, the current and the last page", () => {
    expect(visiblePages(1, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(visiblePages(1, 9)).toEqual([1, 2, 3, 4, null, 9]);
    expect(visiblePages(5, 9)).toEqual([1, null, 4, 5, 6, null, 9]);
    expect(visiblePages(9, 9)).toEqual([1, null, 6, 7, 8, 9]);
    for (let page = 1; page <= 30; page += 1) {
      const shown = visiblePages(page, 30);
      expect(shown.length).toBeLessThanOrEqual(7);
      expect(shown).toContain(page);
      expect(shown[0]).toBe(1);
      expect(shown.at(-1)).toBe(30);
    }
  });

  it("links to the neighbours, marks the current page and says where each link goes", () => {
    renderWithMessages(<PaginationBar page={2} pageCount={4} hrefFor={hrefFor} />);
    const nav = screen.getByRole("navigation", { name: "Pages" });
    expect(within(nav).getByRole("link", { name: /Previous/ })).toHaveAttribute("href", "/blog");
    expect(within(nav).getByRole("link", { name: /Next/ })).toHaveAttribute("href", "/blog?page=3");
    expect(within(nav).getByText("2").closest("[aria-current='page']")).not.toBeNull();
    expect(within(nav).getByRole("link", { name: /^4/ })).toHaveAttribute("href", "/blog?page=4");
  });

  it("has no Previous on the first page and no Next on the last", () => {
    const { rerender } = renderWithMessages(
      <PaginationBar page={1} pageCount={3} hrefFor={hrefFor} />,
    );
    expect(screen.queryByRole("link", { name: /Previous/ })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Next/ })).toBeInTheDocument();
    rerender(inApp(<PaginationBar page={3} pageCount={3} hrefFor={hrefFor} />));
    expect(screen.queryByRole("link", { name: /Next/ })).not.toBeInTheDocument();
  });

  it("draws nothing for one page", () => {
    const { container } = renderWithMessages(
      <PaginationBar page={1} pageCount={1} hrefFor={hrefFor} />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});

describe("BlogHomesCard and BlogPostPropertyCard (ADR-264)", () => {
  it("draws the homes card as a labelled region of plain links", () => {
    renderWithMessages(
      <BlogHomesCard
        title="Find homes in Chennai"
        links={[
          { label: "Homes for sale in Chennai", href: "/resale-and-rent?city=chennai" },
          {
            label: "Homes for rent in Chennai",
            href: "/resale-and-rent?city=chennai&listingType=rent",
          },
        ]}
      />,
    );
    const card = screen.getByRole("region", { name: "Find homes in Chennai" });
    expect(
      within(card)
        .getAllByRole("link")
        .map((link) => link.getAttribute("href")),
    ).toEqual(["/resale-and-rent?city=chennai", "/resale-and-rent?city=chennai&listingType=rent"]);
  });

  it("draws the post card with one link styled as the page's accent button", () => {
    renderWithMessages(
      <BlogPostPropertyCard
        title="Selling or renting your property?"
        actionLabel="Post property"
        href="/post-property"
      />,
    );
    const card = screen.getByRole("region", { name: "Selling or renting your property?" });
    const action = within(card).getByRole("link", { name: "Post property" });
    expect(action).toHaveAttribute("href", "/post-property");
    expect(action.className).toContain("bg-cta");
  });
});

describe("BlogBlocks: a table block (ADR-265)", () => {
  const TABLE: BlogBlock = {
    type: "table",
    header: ["Cost", "Where to read"],
    rows: [
      ["Stamp duty", "See [the guide](https://example.com/g) or [our search](/resale-and-rent)"],
      ["Fee", "<b>plain</b>"],
    ],
  };

  it("draws real table markup with column headings, inside its own scrolling box", () => {
    const { container } = renderWithMessages(<BlogBlocks blocks={[TABLE]} imageUrl={imageUrl} />);
    const table = screen.getByRole("table");
    expect(
      within(table)
        .getAllByRole("columnheader")
        .map((cell) => cell.textContent),
    ).toEqual(["Cost", "Where to read"]);
    expect(
      within(table)
        .getAllByRole("columnheader")
        .every((cell) => cell.getAttribute("scope") === "col"),
    ).toBe(true);
    expect(within(table).getAllByRole("row")).toHaveLength(3);
    const box = container.querySelector("[data-slot='blog-table']") as HTMLElement;
    expect(box.className).toContain("overflow-x-auto");
    expect(box.className).toContain("min-w-full");
    // Positioned, so the hidden "(opens in a new tab)" note of a link cannot escape the box and widen the page.
    expect(box.className).toContain("relative");
    expect(box.getAttribute("tabindex")).toBe("0");
    expect(box).toHaveAccessibleName("Table 1");
    expect(box.contains(table)).toBe(true);
  });

  it("draws links in cells as links and markup in cells as plain text", () => {
    const { container } = renderWithMessages(<BlogBlocks blocks={[TABLE]} imageUrl={imageUrl} />);
    const external = screen.getByRole("link", { name: /the guide/ });
    expect(external).toHaveAttribute("href", "https://example.com/g");
    expect(external.getAttribute("rel")).toContain("noopener");
    expect(screen.getByRole("link", { name: "our search" })).toHaveAttribute(
      "href",
      "/resale-and-rent",
    );
    expect(screen.getByText("<b>plain</b>")).toBeInTheDocument();
    expect(container.querySelector("b")).toBeNull();
  });
});

describe("BlogBlocks: Key points and Also read (ADR-266)", () => {
  const ID = "00000000-0000-4000-8000-0000000000a1";
  const BODY: BlogBlock[] = [
    { type: "heading", level: 2, text: "Section" },
    {
      type: "key_points",
      items: ["First point", "See [the guide](/blog/guide)", "Third point"],
    },
    { type: "also_read", post_id: ID },
  ];

  it("draws Key points as a named box with a visible title and one list item per line, links included", () => {
    renderWithMessages(<BlogBlocks blocks={BODY} imageUrl={imageUrl} />);
    const box = screen.getByRole("region", { name: "Key points" });
    expect(within(box).getByText("Key points")).toBeVisible();
    expect(within(box).getAllByRole("listitem")).toHaveLength(3);
    expect(within(box).getByRole("link", { name: "the guide" })).toHaveAttribute(
      "href",
      "/blog/guide",
    );
  });

  it("does not add a heading, so the article's outline and contents are unchanged", () => {
    renderWithMessages(<BlogBlocks blocks={BODY} imageUrl={imageUrl} />);
    expect(screen.getAllByRole("heading").map((heading) => heading.textContent)).toEqual([
      "Section",
    ]);
    expect(blogSectionsOf(BODY)).toEqual([{ id: "section-1", text: "Section" }]);
  });

  it("draws Also read as a link with the other article's current title", () => {
    renderWithMessages(
      <BlogBlocks
        blocks={BODY}
        imageUrl={imageUrl}
        alsoRead={{ [ID]: { title: "Registration charges explained", href: "/blog/charges" } }}
      />,
    );
    const link = screen.getByRole("link", { name: "Registration charges explained" });
    expect(link).toHaveAttribute("href", "/blog/charges");
    expect(screen.getByText("Also read")).toBeInTheDocument();
  });

  it("draws nothing for an Also read block whose article is not public (no entry)", () => {
    const { container } = renderWithMessages(<BlogBlocks blocks={BODY} imageUrl={imageUrl} />);
    expect(container.querySelector("[data-slot='blog-also-read']")).toBeNull();
    expect(screen.queryByText("Also read")).not.toBeInTheDocument();
  });

  it("draws a title as plain text, never as markup", () => {
    const { container } = renderWithMessages(
      <BlogBlocks
        blocks={[{ type: "also_read", post_id: ID }]}
        imageUrl={imageUrl}
        alsoRead={{ [ID]: { title: "<img src=x onerror=alert(1)>", href: "/blog/x" } }}
      />,
    );
    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByRole("link")).toHaveTextContent("<img src=x onerror=alert(1)>");
  });
});
