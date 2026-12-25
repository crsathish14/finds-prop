// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  Bell,
  Heart,
  Home,
  LayoutDashboard,
  LogOut,
  Phone,
  Search,
  Sparkles,
  User,
} from "lucide-react";
import { describe, expect, it, vi } from "vitest";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Link } from "@/components/ui/link";
import { Logo } from "@/components/ui/logo";
import { AvatarMenu } from "../avatar-menu";
import { BottomBar } from "../bottom-bar";
import { Container } from "../container";
import { MobileDrawer } from "../mobile-drawer";
import type { NavItem } from "../nav-types";
import { PortalShell } from "../portal-shell";
import { SiteFooter } from "../site-footer";
import { SiteHeader } from "../site-header";

const NAV: NavItem[] = [
  { label: "Buy", href: "/search?type=buy", current: true },
  { label: "Rent", href: "/search?type=rent" },
  { label: "Projects", href: "/projects" },
  {
    label: "AI Search",
    href: "/ai-search",
    accent: true,
    icon: <Icon icon={Sparkles} size="sm" />,
  },
  { label: "Contact", href: "/contact" },
];

describe("Container", () => {
  it("is a full-width block with the gutter and a max width, and can be another element", () => {
    const { container } = render(
      <Container as="section" size="narrow">
        Text
      </Container>,
    );
    const section = container.querySelector("section");
    expect(section).toHaveClass("mx-auto", "w-full", "px-gutter");
    expect(section?.className).toContain("--container-narrow");
  });
});

describe("SiteHeader", () => {
  function Example({ bordered = false }: { bordered?: boolean }) {
    return (
      <SiteHeader
        bordered={bordered}
        logo={
          <Link href="/" aria-label="Find Prop, home">
            <Logo name="Find Prop" />
          </Link>
        }
        navLabel="Main"
        nav={NAV}
        actions={<Link href="/sign-in">Sign in</Link>}
        menu={
          <MobileDrawer triggerLabel="Open menu" title="Menu" closeLabel="Close menu" nav={NAV} />
        }
      />
    );
  }

  it("is a banner with a labelled main navigation and marks the current page", () => {
    render(<Example />);
    expect(screen.getByRole("banner")).toBeInTheDocument();
    const nav = screen.getByRole("navigation", { name: "Main" });
    expect(within(nav).getAllByRole("link")).toHaveLength(5);
    expect(within(nav).getByRole("link", { name: "Buy" })).toHaveAttribute("aria-current", "page");
    expect(within(nav).getByRole("link", { name: "Rent" })).not.toHaveAttribute("aria-current");
  });

  it("draws the AI Search link as a copper-tint pill with its icon, not a copper fill (ADD-17)", () => {
    render(<Example />);
    const link = screen.getByRole("link", { name: "AI Search" });
    expect(link).toHaveClass("text-cta-text", "bg-cta-tint", "rounded-pill");
    expect(link).not.toHaveClass("bg-cta");
    expect(link.querySelector("svg")).toBeInTheDocument();
  });

  it("shows the AI Search pill as the current page with a border instead of the underline", () => {
    render(
      <SiteHeader
        logo={<Logo name="Find Prop" />}
        navLabel="Main"
        nav={[
          { label: "Buy", href: "/buy" },
          { label: "AI Search", href: "/ai-search", accent: true, current: true },
        ]}
      />,
    );
    const link = screen.getByRole("link", { name: "AI Search" });
    expect(link).toHaveAttribute("aria-current", "page");
    expect(link).toHaveClass(
      "aria-[current=page]:border-cta-text",
      "aria-[current=page]:after:hidden",
    );
  });

  it("names the home link and puts the actions and the menu button in the header", () => {
    render(<Example />);
    expect(screen.getByRole("link", { name: "Find Prop, home" })).toHaveAttribute("href", "/");
    expect(screen.getByRole("link", { name: "Sign in" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Open menu" })).toBeInTheDocument();
  });

  it("lists two links that share an address, without a duplicate-key warning", () => {
    const warn = vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <SiteHeader
        logo={<Logo name="Find Prop" />}
        navLabel="Main"
        nav={[
          { label: "Buy", href: "/resale-and-rent" },
          { label: "Rent", href: "/resale-and-rent" },
        ]}
      />,
    );
    const nav = screen.getByRole("navigation", { name: "Main" });
    expect(within(nav).getAllByRole("link")).toHaveLength(2);
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it("is sticky, and draws its bottom line only when asked", () => {
    const { rerender } = render(<Example />);
    expect(screen.getByRole("banner")).toHaveClass("sticky", "border-transparent");
    rerender(<Example bordered />);
    expect(screen.getByRole("banner")).toHaveClass("border-line");
  });
});

describe("MobileDrawer", () => {
  it("opens from the menu button as a named dialog with the nav, groups and actions", async () => {
    render(
      <MobileDrawer
        triggerLabel="Open menu"
        title="Menu"
        closeLabel="Close menu"
        nav={NAV}
        groups={[
          {
            label: "Your account",
            items: [
              { label: "Saved homes", href: "/saved", icon: <Icon icon={Heart} />, count: 3 },
            ],
          },
        ]}
        actions={<Button variant="accent">Post property</Button>}
      />,
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Open menu" }));
    const dialog = screen.getByRole("dialog", { name: "Menu" });
    expect(within(dialog).getByRole("link", { name: "Buy" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(within(dialog).getByText("Your account")).toBeInTheDocument();
    expect(within(dialog).getByRole("link", { name: /Saved homes/ })).toHaveTextContent("3");
    expect(within(dialog).getByRole("button", { name: "Post property" })).toBeInTheDocument();
  });

  it("closes when a link is chosen, and with Escape, returning focus to the menu button", async () => {
    render(
      <MobileDrawer triggerLabel="Open menu" title="Menu" closeLabel="Close menu" nav={NAV} />,
    );
    const trigger = screen.getByRole("button", { name: "Open menu" });
    await userEvent.click(trigger);
    await userEvent.click(screen.getByRole("link", { name: "Rent" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await userEvent.click(trigger);
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });
});

describe("AvatarMenu", () => {
  const onSignOut = vi.fn();
  const props = {
    triggerLabel: "Account menu",
    name: "Priya Raman",
    email: "priya@example.com",
    initials: "PR",
    roleLabel: "Builder",
    groups: [
      {
        items: [
          {
            label: "Dashboard",
            href: "/dashboard",
            icon: <Icon icon={LayoutDashboard} />,
            current: true,
          },
          {
            label: "Enquiries",
            href: "/dashboard#enquiries",
            icon: <Icon icon={Bell} />,
            count: 2,
            countTone: "new" as const,
          },
        ],
      },
      {
        items: [
          {
            label: "Sign out",
            icon: <Icon icon={LogOut} />,
            onSelect: onSignOut,
            destructive: true,
          },
        ],
      },
    ],
  };

  it("is a menu button that shows who is signed in, with a role and the workspace links", async () => {
    render(<AvatarMenu {...props} />);
    await userEvent.click(screen.getByRole("button", { name: "Account menu" }));
    const menu = screen.getByRole("menu");
    expect(within(menu).getByText("Priya Raman")).toBeInTheDocument();
    expect(within(menu).getByText("priya@example.com")).toBeInTheDocument();
    expect(within(menu).getByText("Builder")).toBeInTheDocument();
    expect(within(menu).getByRole("menuitem", { name: /Dashboard/ })).toHaveAttribute(
      "href",
      "/dashboard",
    );
    expect(within(menu).getByRole("menuitem", { name: /Enquiries/ })).toHaveTextContent("2");
  });

  it("opens like a bubble from the avatar and shrinks back on close", async () => {
    render(<AvatarMenu {...props} />);
    await userEvent.click(screen.getByRole("button", { name: "Account menu" }));
    const menu = screen.getByRole("menu");
    expect(menu).toHaveClass("origin-(--radix-dropdown-menu-content-transform-origin)");
    expect(menu).toHaveClass("data-[state=open]:animate-bubble-in");
    expect(menu).toHaveClass("data-[state=closed]:animate-bubble-out");
  });

  it("runs the chosen action and closes", async () => {
    render(<AvatarMenu {...props} />);
    await userEvent.click(screen.getByRole("button", { name: "Account menu" }));
    await userEvent.click(screen.getByRole("menuitem", { name: /Sign out/ }));
    expect(onSignOut).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("shows a person icon, not empty letters, when the account has no name yet", async () => {
    render(<AvatarMenu {...props} name="Your account" initials="" />);
    expect(document.querySelector("[data-initials]")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Account menu" }).querySelector("svg.lucide-user"),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Account menu" }));
    expect(within(screen.getByRole("menu")).getByText("Your account")).toBeInTheDocument();
  });

  it("has no name block for a visitor, and hides a phone-only group from the tablet width up", async () => {
    render(
      <AvatarMenu
        triggerLabel="Menu"
        initials=""
        groups={[{ label: "Explore", phoneOnly: true, items: [{ label: "Blog", href: "/blog" }] }]}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Menu" }));
    const menu = screen.getByRole("menu");
    expect(within(menu).queryByText("Your account")).not.toBeInTheDocument();
    expect(within(menu).getByText("Explore")).toHaveClass("md:hidden");
    expect(within(menu).getByRole("menuitem", { name: "Blog" })).toHaveClass("md:hidden");
    expect(menu.querySelector("[role=separator]")).toBeNull();
  });

  it("shows initials as the picture when there is no photo", () => {
    render(<AvatarMenu {...props} />);
    expect(document.querySelector("[data-initials=PR]")).toBeInTheDocument();
  });
});

describe("BottomBar", () => {
  const items = [
    { label: "Home", href: "/", icon: <Icon icon={Home} />, current: true },
    { label: "Search", href: "/search", icon: <Icon icon={Search} /> },
    { label: "Post", href: "/post-property", icon: <Icon icon={Phone} />, raised: true },
    { label: "Saved", href: "/saved", icon: <Icon icon={Heart} />, badge: 3 },
    { label: "Me", href: "/me", icon: <Icon icon={User} /> },
  ];

  it("is a labelled nav of five links, with the current one marked", () => {
    render(<BottomBar navLabel="Primary" items={items} />);
    const nav = screen.getByRole("navigation", { name: "Primary" });
    expect(within(nav).getAllByRole("link")).toHaveLength(5);
    expect(within(nav).getByRole("link", { name: "Home" })).toHaveAttribute("aria-current", "page");
  });

  it("includes the badge in the name of the item, and raises the middle action", () => {
    render(<BottomBar navLabel="Primary" items={items} />);
    expect(screen.getByRole("link", { name: /Saved/ })).toHaveTextContent("3");
    expect(screen.getByRole("link", { name: "Post" }).firstElementChild).toHaveClass("bg-primary");
  });

  it("draws the AI item as a copper-tint disc named AI Search, with a border on its page (ADD-17)", () => {
    const chatItems = [
      { label: "Home", href: "/", icon: <Icon icon={Home} /> },
      { label: "Search", href: "/search", icon: <Icon icon={Search} /> },
      {
        label: "AI",
        href: "/ai-search",
        icon: <Icon icon={Phone} />,
        accent: true,
        ariaLabel: "AI Search",
        current: true,
      },
      { label: "Post", href: "/post-property", icon: <Icon icon={Phone} /> },
      { label: "Me", href: "/me", icon: <Icon icon={User} /> },
    ];
    render(<BottomBar navLabel="Primary" items={chatItems} />);
    const link = screen.getByRole("link", { name: "AI Search" });
    expect(link).toHaveAttribute("aria-current", "page");
    expect(link.firstElementChild).toHaveClass("bg-cta-tint-2", "rounded-pill", "border-2");
    expect(link.firstElementChild).not.toHaveClass("bg-cta");
    // Post is a normal tab beside it, not raised.
    expect(screen.getByRole("link", { name: "Post" }).firstElementChild).not.toHaveClass(
      "bg-primary",
    );
  });

  it("is hidden from 768 px", () => {
    render(<BottomBar navLabel="Primary" items={items} />);
    expect(screen.getByRole("navigation")).toHaveClass("md:hidden");
  });
});

describe("SiteFooter", () => {
  const WORDS = {
    readMore: "Read more",
    readLess: "Read less",
    seeMore: "See more",
    seeLess: "See less",
  };
  const LEGAL = { copyright: "2026 Find Prop", note: "GSTIN: 123" };

  function Example() {
    return (
      <SiteFooter
        logo={<Logo name="Find Prop" tone="on-dark" />}
        about="Search, shortlist and compare homes."
        navLabel="Footer"
        groups={[
          { heading: "Explore", links: [{ label: "Buy a home", href: "/search?type=buy" }] },
          {
            heading: "Company",
            links: [
              { label: "Builder sign in", href: "/builder/sign-in" },
              {
                label: "Partner site",
                href: "https://partner.example",
                external: true,
                newTabLabel: "(opens in a new tab)",
              },
            ],
          },
        ]}
        contacts={[
          { icon: <Icon icon={Phone} />, text: "+91 44 0000 0000", href: "tel:+914400000000" },
        ]}
        words={WORDS}
        legal={{ ...LEGAL, links: [{ label: "Privacy", href: "/privacy" }] }}
      />
    );
  }

  it("is a content-info landmark with link groups, contact details and a bottom strip", () => {
    render(<Example />);
    expect(screen.getByRole("contentinfo")).toBeInTheDocument();
    const nav = screen.getByRole("navigation", { name: "Footer" });
    expect(within(nav).getByRole("heading", { name: "Explore" })).toBeInTheDocument();
    expect(within(nav).getByRole("link", { name: "Buy a home" })).toHaveAttribute(
      "href",
      "/search?type=buy",
    );
    expect(screen.getByRole("link", { name: "+91 44 0000 0000" })).toBeInTheDocument();
    expect(screen.getByText("2026 Find Prop")).toBeInTheDocument();
    expect(screen.getByText("GSTIN: 123")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Privacy" })).toBeInTheDocument();
  });

  it("draws one icon link per network, named by its label, and none without links", () => {
    const { rerender } = render(<Example />);
    expect(screen.queryByRole("list", { name: "Social media" })).toBeNull();
    rerender(
      <SiteFooter
        logo={<Logo name="Find Prop" tone="on-dark" />}
        navLabel="Footer"
        groups={[]}
        words={WORDS}
        social={{
          label: "Social media",
          newTabLabel: "(opens in a new tab)",
          links: [
            {
              network: "facebook",
              href: "https://facebook.com/findprop",
              label: "Find Prop on Facebook",
            },
            { network: "twitter", href: "https://x.com/findprop", label: "Find Prop on X" },
          ],
        }}
        legal={{
          ...LEGAL,
          links: [
            { label: "Privacy", href: "/privacy" },
            { label: "Sitemap", href: "/sitemap" },
          ],
        }}
      />,
    );
    const list = screen.getByRole("list", { name: "Social media" });
    const facebook = within(list).getByRole("link", {
      name: "Find Prop on Facebook (opens in a new tab)",
    });
    expect(facebook).toHaveAttribute("href", "https://facebook.com/findprop");
    expect(facebook).toHaveAttribute("rel", "noopener");
    expect(within(list).getAllByRole("link")).toHaveLength(2);
    expect(list.querySelector("svg[aria-hidden='true']")).not.toBeNull();
    // The admin's page links sit beside the fixed ones.
    expect(screen.getByRole("link", { name: "Sitemap" })).toHaveAttribute("href", "/sitemap");
  });

  it("draws link groups as columns of vertical lists, with no pipes, in two link columns on phones", () => {
    render(<Example />);
    const nav = screen.getByRole("navigation", { name: "Footer" });
    expect(nav).toHaveClass("md:grid-cols-3", "lg:grid-cols-4");
    const list = within(nav).getAllByRole("list")[0];
    expect(list).toHaveClass("grid-cols-2", "md:grid-cols-1");
    for (const item of within(nav).getAllByRole("listitem")) {
      expect(item.className).not.toContain("border-l");
    }
    expect(nav.textContent).not.toContain("|");
  });

  it("keeps 44 px link rows on touch and 28 px rows with a precise pointer from 768 px", () => {
    render(<Example />);
    expect(screen.getByRole("link", { name: "Buy a home" })).toHaveClass(
      "min-h-11",
      "md:pointer-fine:min-h-7",
    );
  });

  it("gives the brand column about 1.6 parts beside the groups from 1024 px", () => {
    render(<Example />);
    const nav = screen.getByRole("navigation", { name: "Footer" });
    expect(nav.parentElement?.className).toContain("lg:grid-cols-[minmax(0,1.6fr)");
  });

  it("sets headings at 16 px semi-bold, links at 14 px and the copyright at 12.5 px", () => {
    render(<Example />);
    expect(screen.getByRole("heading", { name: "Explore" })).toHaveClass(
      "text-body",
      "font-semibold",
    );
    expect(screen.getByRole("link", { name: "Buy a home" })).toHaveClass("text-small", "min-h-11");
    expect(screen.getByText("2026 Find Prop").parentElement).toHaveClass("text-caption");
  });

  it("shows the disclaimer as plain text above the copyright, and nothing when it is empty", () => {
    const { rerender } = render(<Example />);
    expect(document.querySelector("[data-slot='site-footer-disclaimer']")).toBeNull();
    rerender(
      <SiteFooter
        logo={<Logo name="Find Prop" tone="on-dark" />}
        navLabel="Footer"
        groups={[]}
        disclaimer={"Prices are <b>indicative</b>.\nCheck with the builder."}
        words={WORDS}
        legal={LEGAL}
      />,
    );
    const note = document.querySelector("[data-slot='site-footer-disclaimer']");
    expect(note?.textContent).toBe("Prices are <b>indicative</b>.\nCheck with the builder.");
    expect(note?.querySelector("b")).toBeNull();
    expect(screen.getByText("GSTIN: 123")).toBeInTheDocument();
  });

  it("keeps every link of a long group in the page and folds the rest behind See more", async () => {
    const links = Array.from({ length: 13 }, (_, index) => ({
      label: `Link ${index + 1}`,
      href: `/page-${index + 1}`,
    }));
    render(
      <SiteFooter
        logo={<Logo name="Find Prop" tone="on-dark" />}
        navLabel="Footer"
        groups={[{ heading: "Explore", links }]}
        contactHeading="Contact"
        contacts={[{ icon: <Icon icon={Phone} />, text: "9000909000" }]}
        words={WORDS}
        legal={LEGAL}
      />,
    );
    const nav = screen.getByRole("navigation", { name: "Footer" });
    const items = within(nav).getAllByRole("listitem", { hidden: true });
    expect(items).toHaveLength(13);
    expect(items.filter((item) => item.classList.contains("hidden"))).toHaveLength(5);
    expect(screen.getByRole("heading", { name: "Contact" })).toHaveClass("md:hidden");
    const toggle = screen.getByRole("button", { name: "See more" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(toggle);
    expect(screen.getByRole("button", { name: "See less" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    expect(items.some((item) => item.classList.contains("hidden"))).toBe(false);
  });

  it("draws no See more for a short group and no Read more for a short about text", () => {
    render(<Example />);
    expect(screen.queryByRole("button", { name: "See more" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Read more" })).toBeNull();
  });

  it("folds a long about text to three lines behind Read more", async () => {
    const about = "A long sentence about the site. ".repeat(8);
    render(
      <SiteFooter
        logo={<Logo name="Find Prop" tone="on-dark" />}
        about={about}
        navLabel="Footer"
        groups={[]}
        words={WORDS}
        legal={LEGAL}
      />,
    );
    const text = screen.getByText(about.trim());
    expect(text).toHaveClass("line-clamp-3");
    await userEvent.click(screen.getByRole("button", { name: "Read more" }));
    expect(text).not.toHaveClass("line-clamp-3");
    expect(screen.getByRole("button", { name: "Read less" })).toBeInTheDocument();
  });

  it("copes with two links that share an address", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    render(
      <SiteFooter
        logo={<Logo name="Find Prop" tone="on-dark" />}
        navLabel="Footer"
        groups={[
          {
            heading: "Explore",
            links: [
              { label: "Buy a home", href: "/resale-and-rent" },
              { label: "Rent a home", href: "/resale-and-rent" },
            ],
          },
        ]}
        words={WORDS}
        legal={LEGAL}
      />,
    );
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it("opens an external link in a new tab safely", () => {
    render(<Example />);
    const link = screen.getByRole("link", { name: /Partner site/ });
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener");
  });

  it("is a dark surface, so the focus ring switches to the light copper", () => {
    render(<Example />);
    expect(screen.getByRole("contentinfo")).toHaveClass("on-dark", "bg-dark");
  });
});

describe("PortalShell", () => {
  function Example() {
    return (
      <PortalShell
        brand={<Logo name="Find Prop" tone="on-dark" />}
        portalTag="Admin"
        navLabel="Admin"
        groups={[
          {
            items: [
              {
                label: "Overview",
                href: "/admin",
                icon: <Icon icon={LayoutDashboard} />,
                current: true,
              },
              { label: "Leads", href: "/admin/leads", icon: <Icon icon={Bell} />, count: 4 },
            ],
          },
        ]}
        footerItems={[{ label: "Settings", href: "/admin/settings", icon: <Icon icon={User} /> }]}
        topBar={<Link href="/">View site</Link>}
        mobileLogo={<Logo name="Find Prop" />}
        mobileMenu={{ triggerLabel: "Open menu", title: "Admin menu", closeLabel: "Close menu" }}
      >
        <h1>Overview</h1>
      </PortalShell>
    );
  }

  it("has a labelled sidebar nav with counts, a current item and footer items", () => {
    render(<Example />);
    const nav = screen.getAllByRole("navigation", { name: "Admin" })[0] as HTMLElement;
    expect(within(nav).getByRole("link", { name: /Overview/ })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(within(nav).getByRole("link", { name: /Leads/ })).toHaveTextContent("4");
    expect(within(nav).getByRole("link", { name: /Settings/ })).toBeInTheDocument();
  });

  it("keeps each item's text for the icon rail, only hidden visually", () => {
    render(<Example />);
    const label = screen.getAllByText("Leads")[0];
    expect(label).toHaveClass("md:max-portal:sr-only");
  });

  it("gives each nav row hover, focus and press effects, without the hover bar on the current page", () => {
    render(<Example />);
    const nav = screen.getAllByRole("navigation", { name: "Admin" })[0] as HTMLElement;
    const leads = within(nav).getByRole("link", { name: /Leads/ });
    expect(leads).toHaveClass(
      "hover:bg-dark-hover",
      "focus-visible:bg-dark-hover",
      "active:scale-97",
      "hover:before:scale-y-100",
      "focus-visible:before:scale-y-100",
      "aria-[current=page]:before:hidden",
    );
    const icon = leads.firstElementChild as HTMLElement;
    expect(icon).toHaveClass("group-hover/nav:scale-115", "group-active/nav:scale-90");
    expect(within(leads).getByText("Leads")).toHaveClass("group-hover/nav:translate-x-1");
  });

  it("holds the page in a main landmark with the skip target and the top bar", () => {
    render(<Example />);
    expect(screen.getByRole("main")).toHaveAttribute("id", "main");
    expect(
      within(screen.getByRole("main")).getByRole("heading", { name: "Overview" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View site" })).toBeInTheDocument();
  });

  it("opens the same navigation in a drawer on phones", async () => {
    render(<Example />);
    await userEvent.click(screen.getByRole("button", { name: "Open menu" }));
    const dialog = screen.getByRole("dialog", { name: "Admin menu" });
    expect(within(dialog).getByRole("link", { name: /Overview/ })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await userEvent.click(within(dialog).getByRole("link", { name: /Leads/ }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
