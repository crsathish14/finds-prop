// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  CAREERS_PAGE_STARTING_WORDS,
  resolveCareersPage,
  type CareersPageSettings,
} from "@/features/site";
import { renderWithMessages } from "../../../../tests/render-intl";
import { CareersListScreen } from "../careers-list-screen";
import { careersListMode } from "../list-mode";
import type { PublicJobParams } from "../page-params";
import type { CareersPageData } from "../queries";
import type { JobCardView } from "../view";

/**
 * The rules table of CAREERS_UI_PLAN.md, one test for each row (WEB-BL-022), and the two promises about the words:
 * saved words replace the starting words, and an empty box or a hidden section is not drawn.
 */

const card = (slug: string, extra: Partial<JobCardView> = {}): JobCardView => ({
  id: `id-${slug}`,
  slug,
  title: `Title of ${slug}`,
  department: { slug: "sales", name: "Sales" },
  location: "Chennai",
  workMode: "onsite",
  employmentType: "full_time",
  experience: "0 to 2 years",
  summary: `Summary of ${slug}.`,
  snippet: null,
  salaryNote: "₹2 lakh a year",
  closesAt: null,
  postedAt: "2026-11-10T08:00:00+00:00",
  ...extra,
});

function pageOf(
  count: number,
  extra: { total?: number; page?: number; pageCount?: number; items?: JobCardView[] } = {},
): CareersPageData {
  const items =
    extra.items ?? Array.from({ length: Math.min(count, 12) }, (_, at) => card(`job-${at}`));
  const total = extra.total ?? count;
  return {
    list: {
      items,
      total,
      page: extra.page ?? 1,
      pageSize: 12,
      pageCount: extra.pageCount ?? Math.max(1, Math.ceil(total / 12)),
    },
    filters: {
      departments: [{ slug: "sales", name: "Sales" }],
      locations: ["Chennai", "Madurai"],
      total,
    },
    department: "",
    nothingOpen: total === 0,
  };
}

const NO_PARAMS: PublicJobParams = {
  query: "",
  department: "",
  location: "",
  mode: "",
  type: "",
  page: 1,
};

const CONTENT = resolveCareersPage(undefined);

const DUTIES = {
  "job-0": ["First duty of zero.", "Second duty of zero.", "Third duty of zero."],
  "job-1": ["Only duty of one."],
};

function draw(
  data: CareersPageData,
  params: PublicJobParams = NO_PARAMS,
  content = CONTENT,
  duties: Record<string, string[]> = DUTIES,
) {
  return renderWithMessages(
    <CareersListScreen data={data} params={params} content={content} duties={duties} />,
  );
}

const heading = (level: number, name: string | RegExp) =>
  screen.queryByRole("heading", { level, name });

describe("the Careers page rules (CAREERS_UI_PLAN.md, Rules)", () => {
  it("1 to 3 open jobs: wide rows, each with its duties, and no search box", () => {
    const { container } = draw(pageOf(2));
    expect(container.querySelectorAll('[data-slot="job-row-wide"]')).toHaveLength(2);
    expect(container.querySelectorAll('[data-slot="job-card"]')).toHaveLength(0);
    expect(screen.getByText("First duty of zero.")).toBeInTheDocument();
    expect(screen.getByText("Only duty of one.")).toBeInTheDocument();
    expect(screen.queryByRole("search")).not.toBeInTheDocument();
    expect(screen.getByText("2 open jobs")).toBeInTheDocument();
    // The banner, how we work, the open jobs and how to apply are all there.
    expect(heading(1, CONTENT.headline)).toBeInTheDocument();
    expect(heading(2, "How we work")).toBeInTheDocument();
    expect(heading(2, "Open jobs")).toBeInTheDocument();
    expect(heading(2, "How to apply")).toBeInTheDocument();
  });

  it("3 open jobs is still wide rows, and 4 is the cards", () => {
    expect(careersListMode(pageOf(3), NO_PARAMS).rows).toBe(true);
    expect(careersListMode(pageOf(4), NO_PARAMS).rows).toBe(false);
    const { container } = draw(pageOf(4));
    expect(container.querySelectorAll('[data-slot="job-card"]')).toHaveLength(4);
    expect(container.querySelectorAll('[data-slot="job-row-wide"]')).toHaveLength(0);
    expect(screen.queryByRole("search")).not.toBeInTheDocument();
  });

  it("4 or more open jobs: the cards three across, with the banner and the sections around them", () => {
    const { container } = draw(pageOf(6));
    expect(container.querySelector("ul.lg\\:grid-cols-3")).not.toBeNull();
    expect(heading(1, CONTENT.headline)).toBeInTheDocument();
    expect(heading(2, "How to apply")).toBeInTheDocument();
  });

  it("7 or more open jobs: the search box and the filters above the cards", () => {
    expect(careersListMode(pageOf(6), NO_PARAMS).filters).toBe(false);
    expect(careersListMode(pageOf(7), NO_PARAMS).filters).toBe(true);
    draw(pageOf(7));
    expect(screen.getByRole("search")).toBeInTheDocument();
    expect(screen.getByLabelText("Department")).toBeInTheDocument();
  });

  it("a filter in the address: the search box and filters, and the jobs only", () => {
    draw(pageOf(2), { ...NO_PARAMS, mode: "remote" });
    expect(screen.getByRole("search")).toBeInTheDocument();
    expect(heading(2, "How we work")).not.toBeInTheDocument();
    expect(heading(2, "How to apply")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "See open jobs" })).not.toBeInTheDocument();
  });

  it("no open job: the banner without its button, how we work, and the empty state; how to apply is hidden", () => {
    draw(pageOf(0));
    expect(heading(1, CONTENT.headline)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "See open jobs" })).not.toBeInTheDocument();
    expect(heading(2, "How we work")).toBeInTheDocument();
    expect(screen.getByText("No open jobs right now")).toBeInTheDocument();
    expect(heading(2, "How to apply")).not.toBeInTheDocument();
    expect(screen.queryByRole("search")).not.toBeInTheDocument();
    expect(screen.queryByText(/Jobs in:/)).not.toBeInTheDocument();
  });

  it("page 2 onwards: jobs only, under one level-1 title", () => {
    draw(pageOf(30, { page: 2, pageCount: 3 }), { ...NO_PARAMS, page: 2 });
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(heading(1, "Open jobs")).toBeInTheDocument();
    expect(heading(2, "How we work")).not.toBeInTheDocument();
    expect(screen.queryByText(CONTENT.text ?? "")).not.toBeInTheDocument();
    expect(screen.getByRole("search")).toBeInTheDocument();
  });

  it("a filtered list: jobs only, under one level-1 title, and the title falls back to a fixed label when the admin left it empty", () => {
    const bare = resolveCareersPage({
      ...CAREERS_PAGE_STARTING_WORDS,
      openJobsHeading: "",
    });
    draw(pageOf(1), { ...NO_PARAMS, query: "sales" }, bare);
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(heading(1, "Careers")).toBeInTheDocument();
  });

  it("the banner button leads to the open jobs, and the place comes from the open jobs", () => {
    draw(pageOf(2));
    const button = screen.getByRole("link", { name: "See open jobs" });
    expect(button).toHaveAttribute("href", "#open-jobs");
    expect(document.getElementById("open-jobs")).not.toBeNull();
    expect(screen.getByText("Chennai, Madurai", { exact: false })).toBeInTheDocument();
  });

  it("names how many more places there are after the first three", () => {
    const data = pageOf(2);
    data.filters.locations = ["A", "B", "C", "D", "E"];
    draw(data);
    expect(screen.getByText(/A, B, C and 2 more places/)).toBeInTheDocument();
  });

  it("a job with no pay or experience shows no blank line", () => {
    const { container } = draw(
      pageOf(1, { items: [card("job-0", { experience: "", salaryNote: null })] }),
    );
    const row = container.querySelector<HTMLElement>('[data-slot="job-row-wide"]');
    expect(row).not.toBeNull();
    // Only the place, the work mode and the type: one list of facts, no second one.
    expect(within(row as HTMLElement).getAllByRole("list")).toHaveLength(2);
    expect((row as HTMLElement).textContent).not.toMatch(/Experience|Pay/);
  });

  it("a job with no duties draws its row without the duties column", () => {
    const { container } = draw(pageOf(1), NO_PARAMS, CONTENT, {});
    expect(screen.queryByText("What you will do")).not.toBeInTheDocument();
    expect(container.querySelectorAll('[data-slot="job-row-wide"]')).toHaveLength(1);
  });
});

describe("the words of the page (WEB-BL-022)", () => {
  const SAVED: CareersPageSettings = {
    eyebrow: "Work with us",
    headline: "Build homes with us",
    emphasis: "homes",
    text: "A saved sentence.",
    buttonLabel: "Jobs",
    imageUrl: "",
    imageAlt: "",
    howWeWork: {
      show: true,
      heading: "Our way",
      points: [{ title: "Be kind.", text: "Always." }],
    },
    openJobsHeading: "Roles",
    howToApply: { show: true, heading: "Steps", steps: [{ title: "Apply.", text: "Soon." }] },
    metaTitle: "Careers page",
    metaDescription: "A saved description.",
  };

  it("saved words replace the starting words everywhere", () => {
    draw(pageOf(2), NO_PARAMS, resolveCareersPage(SAVED));
    expect(heading(1, "Build homes with us")).toBeInTheDocument();
    expect(screen.getByText("homes").tagName).toBe("EM");
    expect(screen.getByText("Work with us")).toBeInTheDocument();
    expect(screen.getByText("A saved sentence.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Jobs" })).toBeInTheDocument();
    expect(heading(2, "Our way")).toBeInTheDocument();
    expect(heading(3, "Be kind.")).toBeInTheDocument();
    expect(heading(2, "Roles")).toBeInTheDocument();
    expect(heading(2, "Steps")).toBeInTheDocument();
    expect(screen.queryByText(CAREERS_PAGE_STARTING_WORDS.headline)).not.toBeInTheDocument();
    expect(screen.queryByText("Start with the buyer.")).not.toBeInTheDocument();
    expect(screen.queryByText("Choose a job.")).not.toBeInTheDocument();
  });

  it("an empty box is not drawn, and does not fall back to the starting words", () => {
    draw(
      pageOf(2),
      NO_PARAMS,
      resolveCareersPage({
        ...SAVED,
        eyebrow: "",
        text: "  ",
        buttonLabel: "",
        openJobsHeading: "",
      }),
    );
    expect(heading(1, "Build homes with us")).toBeInTheDocument();
    expect(screen.queryByText(CAREERS_PAGE_STARTING_WORDS.eyebrow)).not.toBeInTheDocument();
    expect(screen.queryByText(CAREERS_PAGE_STARTING_WORDS.text)).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /open jobs/i })).not.toBeInTheDocument();
    expect(heading(2, "Open jobs")).not.toBeInTheDocument();
    // The jobs are still there, under no heading of their own.
    expect(screen.getAllByRole("link", { name: /View job and apply/ })).toHaveLength(2);
  });

  it("a hidden section is not drawn, and a section with no points is not drawn", () => {
    draw(
      pageOf(2),
      NO_PARAMS,
      resolveCareersPage({
        ...SAVED,
        howWeWork: { show: false, heading: "Our way", points: [{ title: "Be kind.", text: "" }] },
        howToApply: { show: true, heading: "Steps", steps: [] },
      }),
    );
    expect(heading(2, "Our way")).not.toBeInTheDocument();
    expect(screen.queryByText("Be kind.")).not.toBeInTheDocument();
    expect(heading(2, "Steps")).not.toBeInTheDocument();
  });

  it("a section with no heading keeps the outline whole: its items are level-2 headings", () => {
    draw(
      pageOf(2),
      NO_PARAMS,
      resolveCareersPage({
        ...SAVED,
        howWeWork: { show: true, heading: "", points: [{ title: "Be kind.", text: "Always." }] },
      }),
    );
    expect(heading(2, "Be kind.")).toBeInTheDocument();
    expect(heading(3, "Be kind.")).not.toBeInTheDocument();
  });

  it("draws every word as text, never as markup", () => {
    draw(
      pageOf(2),
      NO_PARAMS,
      resolveCareersPage({ ...SAVED, text: "<img src=x onerror=alert(1)>" }),
    );
    expect(screen.getByText("<img src=x onerror=alert(1)>")).toBeInTheDocument();
    expect(document.querySelector("img[src='x']")).toBeNull();
  });
});
