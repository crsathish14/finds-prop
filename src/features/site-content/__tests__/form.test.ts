import { describe, expect, it } from "vitest";
import {
  footerFormOf,
  footerPayloadOf,
  footerPictureOf,
  footerProblemsOf,
  headerFormOf,
  headerPayloadOf,
  headerPictureOf,
  headerProblemsOf,
  linkProblemsOf,
  linkRowsOf,
  standardFooterOf,
  standardHeaderOf,
  type StandardFooter,
  type StandardHeader,
} from "../form";

const STANDARD_HEADER: StandardHeader = {
  brandName: "Find Prop",
  links: [
    { label: "Buy", href: "/resale-and-rent" },
    { label: "Projects", href: "/projects" },
  ],
  cta: { label: "Post property", href: "/post-property" },
};

const STANDARD_FOOTER: StandardFooter = {
  brandName: "Find Prop",
  links: [{ label: "Contact us", href: "/contact" }],
  companyLinks: [{ label: "Blog", href: "/blog" }],
  copyright: "© 2026 Find Prop",
  words: {
    headings: { links: "Explore", companyLinks: "Company" },
    legalLabels: ["Privacy", "Terms", "Refund policy"],
    gstin: "GSTIN: 1",
  },
};

const NO_SOCIAL = {
  facebook: "",
  twitter: "",
  linkedin: "",
  youtube: "",
  instagram: "",
  whatsapp: "",
};
const BLANK_FOOTER = {
  about: "",
  phone: "",
  email: "",
  address: "",
  groups: [],
  social: NO_SOCIAL,
  pageLinks: [],
  copyright: "",
};

describe("UT-site-content-form: the boxes start where the page really is (S7-T10)", () => {
  it("starts the header on what visitors see today when nothing was ever saved", () => {
    expect(headerFormOf({}, STANDARD_HEADER)).toEqual({
      name: "",
      links: STANDARD_HEADER.links,
      ctaLabel: "Post property",
      ctaHref: "/post-property",
    });
  });

  it("starts the header empty when an empty list and no button were saved (ADR-242)", () => {
    expect(headerFormOf({ links: [], cta: null }, STANDARD_HEADER)).toEqual({
      name: "",
      links: [],
      ctaLabel: "",
      ctaHref: "",
    });
    // Each part on its own.
    expect(headerFormOf({ links: [] }, STANDARD_HEADER)).toMatchObject({
      links: [],
      ctaLabel: "Post property",
    });
    expect(headerFormOf({ cta: null }, STANDARD_HEADER)).toMatchObject({
      links: STANDARD_HEADER.links,
      ctaLabel: "",
      ctaHref: "",
    });
  });

  it("starts the header on what is saved, links and button included, never mixed with the standard", () => {
    const saved = {
      name: "Kadal Homes",
      links: [{ label: "Homes", href: "/homes" }],
      cta: { label: "List yours", href: "https://example.com/list" },
    };
    expect(headerFormOf(saved, STANDARD_HEADER)).toEqual({
      name: "Kadal Homes",
      links: [{ label: "Homes", href: "/homes" }],
      ctaLabel: "List yours",
      ctaHref: "https://example.com/list",
    });
  });

  it("starts the header with no button when the standard has none (its page is switched off)", () => {
    const withoutButton: StandardHeader = {
      brandName: STANDARD_HEADER.brandName,
      links: STANDARD_HEADER.links,
    };
    expect(headerFormOf({}, withoutButton)).toMatchObject({ ctaLabel: "", ctaHref: "" });
  });

  it("opens the standard Explore and Company lists as the first two groups when nothing was saved with groups (ADR-267)", () => {
    expect(footerFormOf({}, STANDARD_FOOTER).groups).toEqual([
      { heading: "Explore", links: STANDARD_FOOTER.links },
      { heading: "Company", links: STANDARD_FOOTER.companyLinks },
    ]);
    // Old saved rows: each saved list stays in its own group; an empty saved list starts that group empty (ADR-242).
    expect(footerFormOf({ links: [], companyLinks: [] }, STANDARD_FOOTER).groups).toEqual([
      { heading: "Explore", links: [] },
      { heading: "Company", links: [] },
    ]);
    expect(
      footerFormOf({ links: [{ label: "FAQ", href: "/faq" }] }, STANDARD_FOOTER).groups,
    ).toEqual([
      { heading: "Explore", links: [{ label: "FAQ", href: "/faq" }] },
      { heading: "Company", links: STANDARD_FOOTER.companyLinks },
    ]);
  });

  it("opens exactly the saved groups, social links and page links after a save with groups", () => {
    const saved = {
      groups: [{ heading: "Areas", links: [{ label: "OMR", href: "/omr" }] }],
      social: { facebook: "https://facebook.com/x", whatsapp: "https://wa.me/91" },
      pageLinks: [{ label: "Sitemap", href: "/sitemap" }],
    };
    expect(footerFormOf(saved, STANDARD_FOOTER)).toEqual({
      ...BLANK_FOOTER,
      groups: saved.groups,
      social: { ...NO_SOCIAL, ...saved.social },
      pageLinks: saved.pageLinks,
    });
    // A saved empty list of groups starts empty: the standard lists do not come back (ADR-242).
    expect(footerFormOf({ groups: [] }, STANDARD_FOOTER).groups).toEqual([]);
  });

  it("starts the footer on the saved text and contact lines", () => {
    expect(
      footerFormOf(
        {
          about: "About us",
          contact: { address: "Chennai", phone: "+91 90000 00000", email: "hi@example.com" },
          copyright: "© Me",
        },
        STANDARD_FOOTER,
      ),
    ).toMatchObject({
      about: "About us",
      phone: "+91 90000 00000",
      email: "hi@example.com",
      address: "Chennai",
      copyright: "© Me",
    });
  });

  it("takes the standard header and footer from what the public builders returned, dropping their extras", () => {
    expect(
      standardHeaderOf({
        brandName: "Find Prop",
        links: [
          { label: "AI search", href: "/ai-search", accent: true } as {
            label: string;
            href: string;
          },
        ],
        cta: { label: "Post", href: "/post" },
      }).links,
    ).toEqual([{ label: "AI search", href: "/ai-search" }]);
    expect(
      standardFooterOf({
        brandName: "Find Prop",
        links: [
          { label: "Blog", href: "https://x.test", external: true } as {
            label: string;
            href: string;
          },
        ],
        companyLinks: [],
        copyright: "© 2026",
      }).links,
    ).toEqual([{ label: "Blog", href: "https://x.test" }]);
  });

  it("numbers the rows by place so the page and the browser agree on them", () => {
    expect(
      linkRowsOf(
        [
          { label: "A", href: "/a" },
          { label: "B", href: "/b" },
        ],
        "link",
      ),
    ).toEqual([
      { id: "link-1", label: "A", href: "/a" },
      { id: "link-2", label: "B", href: "/b" },
    ]);
  });
});

describe("UT-site-content-payload: what a save sends (S7-T10)", () => {
  it("sends the header as typed, without the row ids", () => {
    expect(
      headerPayloadOf({
        name: " Kadal ",
        links: [{ id: "link-1", label: "Buy", href: "/buy" } as { label: string; href: string }],
        ctaLabel: "Post",
        ctaHref: "/post",
      }),
    ).toEqual({
      name: " Kadal ",
      links: [{ label: "Buy", href: "/buy" }],
      cta: { label: "Post", href: "/post" },
    });
  });

  it("sends the footer's contact lines under one key", () => {
    expect(
      footerPayloadOf({
        ...BLANK_FOOTER,
        about: "Hi",
        phone: "1",
        email: "a@b.co",
        address: "Here",
        groups: [{ heading: "Company", links: [{ label: "Blog", href: "/blog" }] }],
        social: { ...NO_SOCIAL, twitter: "https://x.com/a" },
        pageLinks: [{ label: "Sitemap", href: "/sitemap" }],
        copyright: "© X",
      }),
    ).toEqual({
      about: "Hi",
      contact: { address: "Here", email: "a@b.co", phone: "1" },
      groups: [{ heading: "Company", links: [{ label: "Blog", href: "/blog" }] }],
      social: { ...NO_SOCIAL, twitter: "https://x.com/a" },
      pageLinks: [{ label: "Sitemap", href: "/sitemap" }],
      copyright: "© X",
    });
  });
});

describe("UT-site-content-problems: the server's problems land on their boxes (S7-T10)", () => {
  const rows = [{ id: "link-1" }, { id: "link-2" }, { id: "link-3" }];

  it("puts a link problem on the row at that place", () => {
    expect(
      linkProblemsOf("links", { "links.1.href": "bad", "links.2.label": "needed" }, rows),
    ).toEqual({ "link-2": { href: "bad" }, "link-3": { label: "needed" } });
  });

  it("keeps both boxes of one row together and ignores a place that has no row", () => {
    expect(
      linkProblemsOf(
        "links",
        { "links.0.label": "a", "links.0.href": "b", "links.9.href": "c" },
        rows,
      ),
    ).toEqual({ "link-1": { label: "a", href: "b" } });
  });

  it("maps the header's boxes, the button's two boxes included", () => {
    expect(
      headerProblemsOf(
        { name: "long", "cta.label": "needed", "cta.href": "bad", "links.0.href": "x" },
        rows,
      ),
    ).toEqual({
      name: "long",
      ctaLabel: "needed",
      ctaHref: "bad",
      links: { "link-1": { href: "x" } },
    });
    expect(headerProblemsOf({}, rows)).toEqual({});
  });

  it("maps the footer's boxes, the contact lines from under their group", () => {
    expect(
      footerProblemsOf(
        {
          about: "long",
          "contact.email": "bad email",
          "contact.phone": "long",
          "contact.address": "long",
          copyright: "long",
          "groups.1.heading": "needed",
          "groups.1.links.2.href": "bad link",
          "groups.0.links.0.label": "needed",
          "social.twitter": "https only",
          "pageLinks.1.label": "needed",
        },
        [
          { id: "group-1", links: rows },
          { id: "group-2", links: rows },
        ],
        rows,
      ),
    ).toEqual({
      about: "long",
      address: "long",
      email: "bad email",
      phone: "long",
      copyright: "long",
      groups: {
        "group-1": { links: { "link-1": { label: "needed" } } },
        "group-2": { heading: "needed", links: { "link-3": { href: "bad link" } } },
      },
      social: { twitter: "https only" },
      pageLinks: { "link-2": { label: "needed" } },
    });
  });
});

describe("UT-site-content-picture: the small pictures follow the same rules as the public pages (S7-T10)", () => {
  const typed = (over: Record<string, unknown> = {}) => ({
    name: "",
    links: [{ label: "Buy", href: "/buy" }],
    ctaLabel: "",
    ctaHref: "",
    ...over,
  });

  it("shows the typed name, links and button", () => {
    expect(
      headerPictureOf(
        typed({ name: " Kadal ", ctaLabel: "Post", ctaHref: "/post" }),
        STANDARD_HEADER,
      ),
    ).toEqual({ brandName: "Kadal", links: ["Buy"], cta: "Post" });
  });

  it("falls back to the standard name when the name box is empty, but shows no links and no button when those boxes are empty (ADR-242)", () => {
    expect(headerPictureOf(typed({ links: [] }), STANDARD_HEADER)).toEqual({
      brandName: "Find Prop",
      links: [],
    });
  });

  it("leaves out a link with no name yet, and draws no button when the standard has none", () => {
    const noButton: StandardHeader = {
      brandName: STANDARD_HEADER.brandName,
      links: STANDARD_HEADER.links,
    };
    expect(
      headerPictureOf(
        typed({
          links: [
            { label: "  ", href: "/x" },
            { label: "Rent", href: "/r" },
          ],
        }),
        noButton,
      ),
    ).toEqual({ brandName: "Find Prop", links: ["Rent"] });
  });

  it("shows no groups when none are typed, and the standard copyright line (ADR-242)", () => {
    expect(footerPictureOf(BLANK_FOOTER, STANDARD_FOOTER)).toEqual({
      brandName: "Find Prop",
      contacts: [],
      groups: [],
      social: [],
      legalLabels: ["Privacy", "Terms", "Refund policy"],
      gstin: "GSTIN: 1",
      copyright: "© 2026 Find Prop",
    });
  });

  it("shows the footer's contact lines in the public order, and the standard line when none is typed", () => {
    expect(
      footerPictureOf(
        { ...BLANK_FOOTER, about: " About ", phone: "+91 1", email: "a@b.co", address: "Chennai" },
        STANDARD_FOOTER,
      ),
    ).toMatchObject({
      about: "About",
      contacts: ["Chennai", "+91 1", "a@b.co"],
      copyright: "© 2026 Find Prop",
    });
  });

  it("shows typed groups with their filled links, leaves out a group with none, and lists networks and page links", () => {
    const picture = footerPictureOf(
      {
        ...BLANK_FOOTER,
        about: " ",
        groups: [
          {
            heading: " Areas ",
            links: [
              { label: "OMR", href: "/omr" },
              { label: " ", href: "" },
            ],
          },
          { heading: "Empty", links: [{ label: "", href: "/x" }] },
        ],
        social: {
          ...NO_SOCIAL,
          instagram: "https://instagram.com/a",
          facebook: "https://f.example",
        },
        pageLinks: [{ label: "Sitemap", href: "/sitemap" }],
        copyright: "© Me",
      },
      STANDARD_FOOTER,
    );
    expect(picture.groups).toEqual([{ heading: "Areas", labels: ["OMR"] }]);
    // The fixed order of the networks, not the order typed.
    expect(picture.social).toEqual(["facebook", "instagram"]);
    expect(picture.legalLabels).toEqual(["Privacy", "Terms", "Refund policy", "Sitemap"]);
    expect(picture).not.toHaveProperty("about");
    expect(picture.copyright).toBe("© Me");
  });
});
