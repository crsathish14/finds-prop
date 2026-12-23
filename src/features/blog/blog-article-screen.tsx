import { useTranslations } from "next-intl";
import { BlogArticleHeader } from "@/components/domain/blog-article-header";
import { BlogBlocks, blogSectionsOf } from "@/components/domain/blog-blocks";
import { BlogContents } from "@/components/domain/blog-contents";
import { BlogTagList } from "@/components/domain/blog-filters";
import { BlogRelatedPosts } from "@/components/domain/blog-related-posts";
import { Container } from "@/components/layout/container";
import { Breadcrumb } from "@/components/patterns/breadcrumb";
import { cn } from "@/lib/cn";
import { JsonLd } from "@/features/seo";
import { BlogShareLinks } from "./blog-share-links";
import { cardDataOf } from "./blog-list-screen";
import { articleBreadcrumbs, articleDocument } from "./json-ld";
import { blogArticlePath, blogHref, BLOG_PATH } from "./page-params";
import type { BlogArticleView, BlogCardView } from "./view";

/** Fewer level-2 headings than this and the article is short enough to read without a contents list. */
const MIN_SECTIONS_FOR_CONTENTS = 3;

type BlogArticleScreenProps = {
  article: BlogArticleView;
  /** Up to three more articles to read next (already chosen: the same category first, then the newest). */
  related: BlogCardView[];
  /** The address of a stored picture, made by the page from the project's storage address. */
  imageUrl: (path: string) => string;
  /** The site's origin, for the whole addresses in the structured data and the share links. */
  origin: string;
};

/**
 * The public article page below the header (ADR-143 section 4, ADR-144, ADR-261): breadcrumb, the top (category, title,
 * summary, author, dates, reading time, share links, cover), the body drawn from its blocks, the tags, the share links
 * and the "read next" cards. With three or more level-2 headings the page has two columns from 1024 px: the text, and
 * beside it a sticky "In this article" list; below 1024 px the list sits under the cover, closed until tapped. With
 * fewer, there is no list and no side column: one centred column, as before. "Read next" is always full width. Everything the admin typed is drawn as React text (R-SEC-10). The structured data is an Article and the
 * breadcrumb trail. The page hands it what to show, so it reads nothing itself.
 */
export function BlogArticleScreen({ article, related, imageUrl, origin }: BlogArticleScreenProps) {
  const translate = useTranslations("blog.article");
  const crumbs = useTranslations("blog.page.crumb");
  const meta = useTranslations("meta");
  const url = `${origin}${blogArticlePath(article.slug)}`;
  const sections = blogSectionsOf(article.body);
  const withContents = sections.length >= MIN_SECTIONS_FOR_CONTENTS;
  const contentsTitle = translate("contents.title");

  return (
    <Container size="mid" className="py-6 md:py-8">
      <JsonLd data={articleDocument(article, { url, siteName: meta("title") })} />
      <JsonLd
        data={articleBreadcrumbs({
          homeName: crumbs("home"),
          homeUrl: `${origin}/`,
          blogName: crumbs("blog"),
          blogUrl: `${origin}${BLOG_PATH}`,
          title: article.title,
          url,
        })}
      />
      <Breadcrumb
        navLabel={crumbs("nav")}
        backLabel={crumbs("backBlog")}
        items={[
          { label: crumbs("home"), href: "/" },
          { label: crumbs("blog"), href: BLOG_PATH },
          { label: article.title },
        ]}
        truncateLast
        className="mb-6"
      />
      <div
        className={cn(
          withContents && "grid gap-6 lg:grid-cols-[minmax(0,1fr)_var(--w-detail-aside)] lg:gap-10",
        )}
      >
        <article className="flex min-w-0 flex-col gap-8">
          <BlogArticleHeader
            title={article.title}
            excerpt={article.excerpt}
            category={
              article.category
                ? {
                    name: article.category.name,
                    href: blogHref({ category: article.category.slug }),
                  }
                : null
            }
            authorName={article.authorName}
            publishedAt={article.publishedAt}
            readMinutes={article.readMinutes}
            updatedAt={article.updatedAt}
            fill={withContents}
            share={<BlogShareLinks url={url} title={article.title} />}
            cover={
              article.coverUrl
                ? { src: article.coverUrl, alt: article.coverAlt ?? article.title }
                : null
            }
          />
          {withContents ? (
            <BlogContents
              sections={sections}
              title={contentsTitle}
              variant="collapsible"
              className="lg:hidden"
            />
          ) : null}
          <BlogBlocks
            blocks={article.body}
            imageUrl={imageUrl}
            className={cn(withContents && "mx-0 max-w-none")}
          />
          <div
            className={cn(
              "flex w-full min-w-0 flex-col gap-6",
              withContents ? "" : "mx-auto max-w-prose",
            )}
          >
            <BlogTagList
              tags={article.tags.map((tag) => ({ tag, href: blogHref({ tag }) }))}
              clearHref={BLOG_PATH}
              heading={translate("tags")}
            />
            <BlogShareLinks url={url} title={article.title} />
          </div>
        </article>
        {withContents ? (
          <div className="hidden self-start lg:sticky lg:top-24 lg:block">
            <BlogContents sections={sections} title={contentsTitle} variant="rail" />
          </div>
        ) : null}
      </div>
      <BlogRelatedPosts
        articles={related.map(cardDataOf)}
        allHref={BLOG_PATH}
        className="mt-10 border-t border-line pt-8"
      />
    </Container>
  );
}
