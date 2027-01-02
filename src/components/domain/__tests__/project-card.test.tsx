// @vitest-environment jsdom
import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import en from "@/i18n/messages/en.json";
import { renderWithMessages } from "../../../../tests/render-intl";
import { ProjectCard, ProjectCardSkeleton, type ProjectCardData } from "../project-card";

const project: ProjectCardData = {
  href: "/projects/kadal-vista",
  name: "Kadal Vista",
  developerName: "Kadal Homes",
  locality: "OMR Navalur",
  city: "Chennai",
  priceRupees: 78_00_000,
  priceType: "basic",
  bedrooms: [3, 2, 3],
  status: "under_construction",
  featured: true,
  cover: { src: "/design-lab/listings/home-a.svg", alt: "A drawn tower" },
};

const words = en.domain.projectCard;

describe("ProjectCard: one project in a grid (S4-T01)", () => {
  it("shows the developer, name, place, price with what it means, BHK sizes and the status badge", () => {
    renderWithMessages(<ProjectCard project={project} />);
    expect(screen.getByText("Kadal Homes")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 3, name: "Kadal Vista" })).toBeInTheDocument();
    expect(screen.getByText("OMR Navalur, Chennai")).toBeInTheDocument();
    expect(screen.getByText("₹78 L basic price")).toBeInTheDocument();
    expect(screen.queryByText("Featured")).not.toBeInTheDocument();
    expect(screen.getByText(words.status.underConstruction)).toBeInTheDocument();
  });

  it("shows the Prime badge only for a Prime project (ADR-208)", () => {
    const { unmount } = renderWithMessages(<ProjectCard project={{ ...project, prime: true }} />);
    expect(screen.getByText(words.prime)).toBeInTheDocument();
    unmount();
    renderWithMessages(<ProjectCard project={project} />);
    expect(screen.queryByText(words.prime)).not.toBeInTheDocument();
  });

  it("shows the locality alone when the project has no city", () => {
    renderWithMessages(<ProjectCard project={{ ...project, city: "" }} />);
    expect(screen.getByText("OMR Navalur")).toBeInTheDocument();
    expect(screen.queryByText(/OMR Navalur,/)).toBeNull();
  });

  it("lists each BHK size once, smallest first", () => {
    renderWithMessages(<ProjectCard project={project} />);
    const sizes = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(sizes.map((item) => item.textContent)).toEqual(["2 BHK", "3 BHK"]);
  });

  it("is one link target: the name link goes to the project, and the picture has its alt text", () => {
    renderWithMessages(<ProjectCard project={project} />);
    const link = screen.getByRole("link", { name: "Kadal Vista" });
    expect(link).toHaveAttribute("href", project.href);
    expect(link).toHaveAttribute("data-stretched");
    expect(screen.getAllByRole("link")).toHaveLength(1);
    expect(screen.getByAltText("A drawn tower")).toBeInTheDocument();
  });

  it("says the status in words for each of the three statuses", () => {
    const labels = {
      new_launch: words.status.newLaunch,
      under_construction: words.status.underConstruction,
      ready_to_move: words.status.readyToMove,
    } as const;
    for (const [status, label] of Object.entries(labels)) {
      const view = renderWithMessages(
        <ProjectCard project={{ ...project, status: status as keyof typeof labels }} />,
      );
      expect(screen.getByText(label)).toBeInTheDocument();
      view.unmount();
    }
  });

  it.each([
    ["per_sqft", 8_500, "₹8,500 per sq ft"],
    ["basic", 78_00_000, "₹78 L basic price"],
    ["all_inclusive", 1_42_00_000, "₹1.42 Cr all inclusive"],
    ["rent_per_month", 45_000, "₹45,000 per month"],
    ["rent_per_sqft_month", 85, "₹85 per sq ft per month"],
  ] as const)("says what a %s price means", (priceType, priceRupees, text) => {
    renderWithMessages(<ProjectCard project={{ ...project, priceType, priceRupees }} />);
    expect(screen.getByText(text)).toBeInTheDocument();
  });

  it("shows a price with no known type alone", () => {
    renderWithMessages(<ProjectCard project={{ ...project, priceType: null }} />);
    expect(screen.getByText("₹78 L")).toBeInTheDocument();
  });

  it("shows a For sale or For rent badge for a commercial project, and none otherwise", () => {
    const sale = renderWithMessages(<ProjectCard project={{ ...project, offerType: "sale" }} />);
    expect(screen.getByText(words.offer.sale)).toBeInTheDocument();
    sale.unmount();
    const rent = renderWithMessages(<ProjectCard project={{ ...project, offerType: "rent" }} />);
    expect(screen.getByText(words.offer.rent)).toBeInTheDocument();
    rent.unmount();
    renderWithMessages(<ProjectCard project={project} />);
    expect(screen.queryByText(words.offer.sale)).toBeNull();
    expect(screen.queryByText(words.offer.rent)).toBeNull();
  });

  it("leaves out what is missing, never showing blanks or zeros", () => {
    renderWithMessages(
      <ProjectCard
        project={{
          href: "/projects/x",
          name: "Quiet Court",
          locality: "Porur",
          city: "Chennai",
          priceRupees: 0,
          bedrooms: [],
          cover: null,
        }}
      />,
    );
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
    expect(screen.queryByText(/₹/)).not.toBeInTheDocument();
    expect(screen.queryByRole("img", { name: words.verified })).not.toBeInTheDocument();
    expect(document.querySelector("[data-slot=badge]")).not.toBeInTheDocument();
    expect(document.querySelector("[data-slot=card-cover-fallback]")).toBeInTheDocument();
  });

  it("swaps to the illustrated tile when the picture fails to load", () => {
    renderWithMessages(<ProjectCard project={project} />);
    fireEvent.error(screen.getByAltText("A drawn tower"));
    expect(document.querySelector("[data-slot=card-cover-fallback]")).toBeInTheDocument();
  });

  it("gives the name link the display weight, not the link's own semibold", () => {
    renderWithMessages(<ProjectCard project={project} />);
    const link = screen.getByRole("link", { name: "Kadal Vista" });
    expect(link.className).not.toContain("font-semibold");
  });
});

describe("ProjectCard: the blue tick of a featured project", () => {
  it.each(["grid", "compact", "mini"] as const)(
    "shows a tick named Verified in the %s layout, and no Featured badge",
    (layout) => {
      renderWithMessages(<ProjectCard project={project} layout={layout} />);
      const tick = screen.getByRole("img", { name: words.verified });
      expect(words.verified).toBe("Verified");
      expect(tick.closest("[data-slot=blue-tick]")).toHaveAttribute("title", "Verified");
      expect(screen.queryByText("Featured")).not.toBeInTheDocument();
    },
  );

  it.each(["grid", "compact", "mini"] as const)(
    "shows no tick in the %s layout when the project is not featured",
    (layout) => {
      renderWithMessages(<ProjectCard project={{ ...project, featured: false }} layout={layout} />);
      expect(screen.queryByRole("img", { name: words.verified })).not.toBeInTheDocument();
      expect(document.querySelector("[data-slot=blue-tick]")).not.toBeInTheDocument();
    },
  );

  it("puts the tick over the picture at the bottom right, not at the top right with the heart", () => {
    renderWithMessages(<ProjectCard project={project} />);
    const tick = document.querySelector("[data-slot=blue-tick]");
    expect(tick).toHaveClass("bottom-3", "right-3");
    expect(tick).not.toHaveClass("top-3");
  });

  it("puts the tick at the top right of the small compact picture, clear of its badge", () => {
    renderWithMessages(<ProjectCard project={project} layout="compact" />);
    const tick = document.querySelector("[data-slot=blue-tick]");
    expect(tick).toHaveClass("top-1", "right-1");
    expect(tick).not.toHaveClass("bottom-1");
  });

  it("lets the next badge in line show: Prime, then the status, then For sale or For rent", () => {
    renderWithMessages(<ProjectCard project={{ ...project, prime: true }} />);
    expect(screen.getByText(words.prime)).toBeInTheDocument();
    expect(screen.getByText(words.status.underConstruction)).toBeInTheDocument();
  });
});

describe("ProjectCard: a resale, and the results page's list view (ADR-277)", () => {
  it("shows the Resale badge beside the status, and alone on a compact card", () => {
    const first = renderWithMessages(<ProjectCard project={{ ...project, resale: true }} />);
    expect(screen.getByText(words.resale)).toBeInTheDocument();
    expect(screen.getByText(words.status.underConstruction)).toBeInTheDocument();
    first.unmount();
    renderWithMessages(<ProjectCard project={{ ...project, resale: true }} layout="compact" />);
    expect(screen.getByText(words.resale)).toBeInTheDocument();
    expect(screen.queryByText(words.status.underConstruction)).not.toBeInTheDocument();
  });

  it("puts the picture beside the text in the list layout, still one link", () => {
    renderWithMessages(<ProjectCard project={project} layout="list" />);
    expect(document.querySelector("[data-slot=project-card]")).toHaveAttribute(
      "data-layout",
      "list",
    );
    expect(screen.getByText("Kadal Homes")).toBeInTheDocument();
    expect(screen.getAllByRole("link")).toHaveLength(1);
  });
});

describe("ProjectCard, compact layout (the AI chat's cards page)", () => {
  it("shows the price, name, BHK sizes and locality, and leaves out the developer and the city", () => {
    renderWithMessages(<ProjectCard project={project} layout="compact" />);
    expect(document.querySelector("[data-slot=project-card]")).toHaveAttribute(
      "data-layout",
      "compact",
    );
    expect(screen.getByText("₹78 L basic price")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 3, name: "Kadal Vista" })).toBeInTheDocument();
    const sizes = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(sizes.map((item) => item.textContent)).toEqual(["2 BHK", "3 BHK"]);
    expect(screen.getByText("OMR Navalur")).toBeInTheDocument();
    expect(screen.queryByText("Kadal Homes")).not.toBeInTheDocument();
    expect(screen.queryByText("OMR Navalur, Chennai")).not.toBeInTheDocument();
  });

  it("shows one badge, the strongest of Prime, the status and the offer; a featured project adds no badge", () => {
    const badges = () =>
      [...document.querySelectorAll("[data-slot=badge]")].map((badge) => badge.textContent);
    const first = renderWithMessages(
      <ProjectCard project={{ ...project, prime: true }} layout="compact" />,
    );
    expect(badges()).toEqual([words.prime]);
    first.unmount();
    const second = renderWithMessages(
      <ProjectCard project={{ ...project, featured: false, prime: true }} layout="compact" />,
    );
    expect(badges()).toEqual([words.prime]);
    second.unmount();
    const third = renderWithMessages(
      <ProjectCard project={{ ...project, featured: false }} layout="compact" />,
    );
    expect(badges()).toEqual([words.status.underConstruction]);
    third.unmount();
    const fourth = renderWithMessages(
      <ProjectCard
        project={{ ...project, featured: false, status: null, offerType: "rent" }}
        layout="compact"
      />,
    );
    expect(badges()).toEqual([words.offer.rent]);
    fourth.unmount();
    renderWithMessages(
      <ProjectCard project={{ ...project, featured: false, status: null }} layout="compact" />,
    );
    expect(badges()).toEqual([]);
  });

  it("is one link target and handles a project with nothing but its name and place", () => {
    renderWithMessages(
      <ProjectCard
        project={{ href: "/projects/x", name: "Details to follow", locality: "Madurai", city: "" }}
        layout="compact"
      />,
    );
    expect(screen.getAllByRole("link")).toHaveLength(1);
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
    expect(screen.queryByText(/₹/)).not.toBeInTheDocument();
    expect(document.querySelector("[data-slot=card-cover-fallback]")).toBeInTheDocument();
  });
});

describe("ProjectCardSkeleton", () => {
  it("is hidden from screen readers and holds the card's box", () => {
    const { container } = renderWithMessages(<ProjectCardSkeleton />);
    expect(container.firstElementChild).toHaveAttribute("aria-hidden", "true");
    expect(screen.queryByRole("heading")).not.toBeInTheDocument();
    expect(container.querySelector(".aspect-16\\/10")).toBeInTheDocument();
  });
});

describe("ProjectCard, mini layout (the AI chat's cards page on a phone or tablet)", () => {
  it("shows the price, name, BHK sizes, place and one badge, and leaves out the developer", () => {
    renderWithMessages(<ProjectCard project={project} layout="mini" />);
    expect(document.querySelector("[data-slot=project-card]")).toHaveAttribute(
      "data-layout",
      "mini",
    );
    expect(screen.getByText("₹78 L basic price")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 3, name: "Kadal Vista" })).toBeInTheDocument();
    expect(screen.getByText("2 BHK")).toBeInTheDocument();
    expect(screen.getByText("OMR Navalur")).toBeInTheDocument();
    expect(screen.queryByText("Kadal Homes")).not.toBeInTheDocument();
    expect([...document.querySelectorAll("[data-slot=badge]")]).toHaveLength(1);
    expect(screen.getAllByRole("link")).toHaveLength(1);
  });

  it("holds its box while loading", () => {
    renderWithMessages(<ProjectCardSkeleton layout="mini" />);
    expect(document.querySelector("[data-slot=project-card-skeleton]")).toHaveAttribute(
      "data-layout",
      "mini",
    );
  });
});

describe("ProjectCardSkeleton, compact", () => {
  it("is hidden from screen readers and holds the compact card's box", () => {
    const { container } = renderWithMessages(<ProjectCardSkeleton layout="compact" />);
    expect(container.firstElementChild).toHaveAttribute("aria-hidden", "true");
    expect(container.firstElementChild).toHaveAttribute("data-layout", "compact");
    expect(container.querySelector(".aspect-16\\/10")).not.toBeInTheDocument();
  });
});

describe("ProjectCard: the heart slot (ADR-227)", () => {
  const heart = (
    <button type="button" className="absolute top-2 right-2" aria-label="Save to shortlist" />
  );

  it("draws no heart unless the page gives one", () => {
    renderWithMessages(<ProjectCard project={project} />);
    expect(screen.queryByRole("button", { name: "Save to shortlist" })).not.toBeInTheDocument();
  });

  it.each(["grid", "compact", "mini"] as const)(
    "draws the given heart inside the card in the %s layout, beside the one link",
    (layout) => {
      const { container } = renderWithMessages(
        <ProjectCard project={project} layout={layout} save={heart} />,
      );
      const card = container.querySelector('[data-slot="project-card"]');
      expect(card).not.toBeNull();
      expect(
        within(card as HTMLElement).getByRole("button", { name: "Save to shortlist" }),
      ).toBeInTheDocument();
      expect(within(card as HTMLElement).getAllByRole("link")).toHaveLength(1);
    },
  );
});

describe("ProjectCard: the developer's name links to their page when it has one (ADR-231)", () => {
  it("adds a second link, to the developer, beside the card's own link", () => {
    renderWithMessages(<ProjectCard project={{ ...project, developerHref: "/builders/b-1" }} />);
    const developer = screen.getByRole("link", { name: "Kadal Homes" });
    expect(developer).toHaveAttribute("href", "/builders/b-1");
    expect(screen.getByRole("link", { name: "Kadal Vista" })).toHaveAttribute(
      "href",
      "/projects/kadal-vista",
    );
  });

  it("keeps the developer as plain text without an address", () => {
    renderWithMessages(<ProjectCard project={project} />);
    expect(screen.getByText("Kadal Homes")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Kadal Homes" })).not.toBeInTheDocument();
  });
});
