// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderWithMessages } from "../../../../tests/render-intl";
import { CareersBanner } from "../careers-banner";
import { CareersPoints } from "../careers-points";
import { CareersSteps } from "../careers-steps";
import type { JobCardData } from "../job-card";
import { JobRowWide, JobRowWideSkeleton } from "../job-row-wide";

const JOB: Omit<JobCardData, "summary" | "snippet"> = {
  href: "/careers/sales-associate",
  title: "Sales Associate",
  department: "Sales",
  location: "Chennai",
  workMode: "onsite",
  employmentType: "full_time",
  experience: "0 to 2 years",
  salaryNote: "₹2 lakh a year",
  closesAt: "2026-12-31T18:30:00+05:30",
};

describe("CareersBanner (WEB-BL-022): the top of the Careers page", () => {
  it("has the one level-1 title naming the section, the small line, the sentence, the button and the place", () => {
    renderWithMessages(
      <CareersBanner
        eyebrow="Careers at findsprop"
        title="Help people find the right home."
        emphasis="right home"
        text="A sentence."
        action={{ label: "See open jobs", href: "#open-jobs" }}
        place="Chennai"
      />,
    );
    const title = screen.getByRole("heading", { level: 1 });
    expect(title).toHaveTextContent("Help people find the right home.");
    expect(within(title).getByText("right home").tagName).toBe("EM");
    expect(screen.getByRole("region", { name: "Help people find the right home." })).toBeTruthy();
    expect(screen.getByText("Careers at findsprop")).toBeInTheDocument();
    expect(screen.getByText("A sentence.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "See open jobs" })).toHaveAttribute(
      "href",
      "#open-jobs",
    );
    expect(screen.getByText("Chennai")).toBeInTheDocument();
    expect(screen.getByText(/Jobs in:/)).toHaveClass("sr-only");
  });

  it("leaves out every part it is not given, and draws the arch panel without a picture", () => {
    const { container } = renderWithMessages(<CareersBanner title="Only a headline" />);
    expect(screen.getByRole("heading", { level: 1, name: "Only a headline" })).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(container.querySelector("p")).toBeNull();
    expect(container.querySelector('[data-slot="careers-banner-panel"]')).not.toBeNull();
    expect(container.querySelector("img")).toBeNull();
  });

  it("draws a picture with its description instead of the panel, and a decorative one with none", () => {
    const first = renderWithMessages(
      <CareersBanner
        title="A headline"
        image={{ src: "/design-lab/sponsor-photos/photo-a.svg", alt: "The team at work" }}
      />,
    );
    expect(screen.getByRole("img", { name: "The team at work" })).toBeInTheDocument();
    expect(first.container.querySelector('[data-slot="careers-banner-panel"]')).toBeNull();
    first.unmount();
    const { container } = renderWithMessages(
      <CareersBanner
        title="A headline"
        image={{ src: "/design-lab/sponsor-photos/photo-a.svg", alt: "" }}
      />,
    );
    expect(container.querySelector("img")).toHaveAttribute("alt", "");
  });

  it("can be a level-2 title when it sits inside another page", () => {
    renderWithMessages(<CareersBanner title="In a lab" titleAs="h2" />);
    expect(screen.getByRole("heading", { level: 2, name: "In a lab" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { level: 1 })).not.toBeInTheDocument();
  });

  it("draws the words as text, never as markup", () => {
    renderWithMessages(<CareersBanner title="<b>bold</b>" text="<i>x</i>" />);
    expect(screen.getByText("<b>bold</b>")).toBeInTheDocument();
    expect(document.querySelector("b")).toBeNull();
  });
});

describe("JobRowWide (WEB-BL-022): one open job in full width", () => {
  it("has the title as a level-3 heading, the facts, the duties and one link named with the job", () => {
    renderWithMessages(
      <JobRowWide job={JOB} duties={["First duty.", "Second duty.", "Third duty."]} />,
    );
    expect(screen.getByRole("heading", { level: 3, name: "Sales Associate" })).toBeInTheDocument();
    expect(screen.getByText("Sales")).toBeInTheDocument();
    expect(screen.getByText(/Chennai/)).toBeInTheDocument();
    expect(screen.getByText("On site")).toBeInTheDocument();
    expect(screen.getByText("Full time")).toBeInTheDocument();
    expect(screen.getByText(/0 to 2 years/)).toBeInTheDocument();
    expect(screen.getByText("₹2 lakh a year")).toBeInTheDocument();
    expect(screen.getAllByRole("link")).toHaveLength(1);
    const link = screen.getByRole("link", { name: /View job and apply/ });
    expect(link).toHaveAccessibleName("View job and apply: Sales Associate");
    expect(link).toHaveAttribute("href", "/careers/sales-associate");
    const duties = screen.getByRole("heading", { level: 4, name: "What you will do" });
    expect(duties).toBeInTheDocument();
    expect(screen.getAllByText(/duty\./)).toHaveLength(3);
  });

  it("says when applications close, in a time element", () => {
    const { container } = renderWithMessages(<JobRowWide job={JOB} />);
    expect(container.querySelector("time")).toHaveAttribute("datetime", JOB.closesAt);
  });

  it("shows no blank line for a job with no experience, pay or closing date", () => {
    const { container } = renderWithMessages(
      <JobRowWide job={{ ...JOB, experience: undefined, salaryNote: null, closesAt: null }} />,
    );
    expect(container.querySelectorAll("ul")).toHaveLength(1);
    expect(container.textContent).not.toMatch(/Experience|Pay|Apply by/);
    expect(container.querySelector("time")).toBeNull();
  });

  it("shows only the facts the job has: no pay means no pay line, but the experience stays", () => {
    const { container } = renderWithMessages(<JobRowWide job={{ ...JOB, salaryNote: null }} />);
    expect(screen.getByText(/0 to 2 years/)).toBeInTheDocument();
    expect(container.textContent).not.toContain("Pay:");
  });

  it("draws no duties column when there are none, and no department when it has none", () => {
    renderWithMessages(<JobRowWide job={{ ...JOB, department: null }} />);
    expect(screen.queryByRole("heading", { level: 4 })).not.toBeInTheDocument();
    expect(screen.queryByText("Sales")).not.toBeInTheDocument();
  });

  it("draws duties as text, never as markup", () => {
    renderWithMessages(<JobRowWide job={JOB} duties={["<img src=x onerror=alert(1)>"]} />);
    expect(screen.getByText("<img src=x onerror=alert(1)>")).toBeInTheDocument();
    expect(document.querySelector("img")).toBeNull();
  });

  it("has a loading shape hidden from screen readers", () => {
    const { container } = renderWithMessages(<JobRowWideSkeleton />);
    expect(container.firstElementChild).toHaveAttribute("aria-hidden", "true");
  });
});

describe("CareersPoints (WEB-BL-022): How we work", () => {
  it("has a level-2 heading and the points as level-3 titles in a list", () => {
    renderWithMessages(
      <CareersPoints
        heading="How we work"
        items={[
          { title: "Start with the buyer.", text: "Facts first." },
          { title: "Meet people.", text: "In person." },
        ]}
      />,
    );
    expect(screen.getByRole("heading", { level: 2, name: "How we work" })).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByRole("heading", { level: 3, name: "Start with the buyer." })).toBeTruthy();
    expect(screen.getByText("Facts first.")).toBeInTheDocument();
  });

  it("without a heading the titles are level 2, so the outline never skips a level", () => {
    renderWithMessages(<CareersPoints items={[{ title: "A point." }, { text: "Only text." }]} />);
    expect(screen.getByRole("heading", { level: 2, name: "A point." })).toBeInTheDocument();
    expect(screen.getByText("Only text.")).toBeInTheDocument();
    expect(screen.getAllByRole("heading")).toHaveLength(1);
  });
});

describe("CareersSteps (WEB-BL-022): How to apply", () => {
  it("is an ordered list whose steps are numbered in order, for screen readers too", () => {
    renderWithMessages(
      <CareersSteps
        heading="How to apply"
        items={[
          { title: "Choose a job.", text: "Read it." },
          { title: "Send your resume.", text: "On the job page." },
          { title: "We get in touch.", text: "Soon." },
        ]}
      />,
    );
    expect(screen.getByRole("heading", { level: 2, name: "How to apply" })).toBeInTheDocument();
    const list = screen.getByRole("list");
    expect(list.tagName).toBe("OL");
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(3);
    expect(items[1]).toHaveTextContent("Step 2:");
    expect(within(items[1] as HTMLElement).getByRole("heading", { level: 3 })).toHaveTextContent(
      "Send your resume.",
    );
  });

  it("without a heading the titles are level 2", () => {
    renderWithMessages(<CareersSteps items={[{ title: "Only step." }]} />);
    expect(screen.getByRole("heading", { level: 2, name: "Only step." })).toBeInTheDocument();
  });
});
