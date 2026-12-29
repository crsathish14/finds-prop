// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { renderWithMessages } from "../../../../tests/render-intl";
import { CareersBanner } from "../careers-banner";
import { CareersItemsField, type CareersItemRow } from "../careers-items-field";
import { CareersPictureField, type CareersPictureFieldWords } from "../careers-picture-field";
import { JobManager, type JobManagerProps } from "../job-manager";
import { SiteCareersPreview } from "../site-careers-preview";
import { SiteContentLayout } from "../site-content-layout";

describe("CareersBanner fixes (WEB-BL-022): a long button and place on a phone, and the arches", () => {
  const LONG = "W".repeat(24);

  it("lets the button words wrap inside the banner instead of running off the edge", () => {
    renderWithMessages(
      <CareersBanner
        title="A headline"
        action={{ label: LONG, href: "#jobs" }}
        place={`${"M".repeat(60)} and more places`}
      />,
    );
    const button = screen.getByRole("link", { name: LONG });
    // The button may grow taller and break its words; it never keeps one line however long they are.
    expect(button).toHaveClass("whitespace-normal", "h-auto", "max-w-full");
    expect(button).not.toHaveClass("whitespace-nowrap");
  });

  it("lets the place line shrink and wrap", () => {
    renderWithMessages(
      <CareersBanner title="A headline" place={`${"M".repeat(60)} and more places`} />,
    );
    const line = screen.getByText(/and more places/).closest("p");
    expect(line).toHaveClass("min-w-0", "max-w-full");
  });

  it("draws the arches whole at any shape of panel: the picture is fitted, not cropped", () => {
    const { container } = renderWithMessages(<CareersBanner title="A headline" />);
    const drawing = container.querySelector('[data-slot="careers-banner-panel"] svg');
    expect(drawing?.getAttribute("preserveAspectRatio")).toBe("xMidYMax meet");
    // A wide drawing, so the panel of a wide screen is filled by arches whose curved tops show.
    const [, , width, height] = (drawing?.getAttribute("viewBox") ?? "").split(" ").map(Number);
    expect(width).toBeGreaterThan(height ?? 0);
    const outer = container.querySelector('[data-slot="careers-banner-panel"] path');
    // The outer arch's curve starts below the top of the drawing and ends above its bottom.
    expect(outer?.getAttribute("d")).toMatch(/a280 280 0 0 1 560 0/);
  });
});

describe("JobManager: the Page content button (WEB-BL-022)", () => {
  const base: JobManagerProps = {
    addHref: "/admin/careers/new",
    onDepartments: vi.fn(),
    tabs: { options: [{ value: "all", count: 0 }], value: "all", onChange: vi.fn() },
    department: { options: [], value: "", onChange: vi.fn() },
    search: { value: "", onChange: vi.fn() },
    caption: "Jobs",
    rows: [],
    countText: "0 jobs",
  };

  it("links to the page that edits the words and picture of the public Careers page", () => {
    renderWithMessages(<JobManager {...base} contentHref="/admin/careers/content" />);
    expect(screen.getByRole("link", { name: "Page content" })).toHaveAttribute(
      "href",
      "/admin/careers/content",
    );
  });

  it("leaves the button out when it has nowhere to go", () => {
    renderWithMessages(<JobManager {...base} />);
    expect(screen.queryByRole("link", { name: "Page content" })).toBeNull();
  });
});

describe("SiteContentLayout: a page that is not one of the tabs (WEB-BL-022)", () => {
  const setup = (extra: Record<string, unknown> = {}) =>
    render(
      <SiteContentLayout
        title="Careers page"
        description="d"
        previewLabel="Preview"
        preview={<p>the picture</p>}
        footer={<p>the save bar</p>}
        {...extra}
      >
        <p>the boxes</p>
      </SiteContentLayout>,
    );

  it("draws no tab bar without tabs, and a way back when it is given one", () => {
    setup({ back: { href: "/admin/careers", label: "Back to Careers" } });
    expect(screen.queryByRole("navigation")).toBeNull();
    expect(screen.getByRole("link", { name: "Back to Careers" })).toHaveAttribute(
      "href",
      "/admin/careers",
    );
    expect(screen.getByRole("heading", { level: 1, name: "Careers page" })).toBeInTheDocument();
  });

  it("has no way back unless asked", () => {
    setup();
    expect(screen.queryByRole("link")).toBeNull();
  });
});

describe("SiteCareersPreview (WEB-BL-022)", () => {
  it("is hidden from screen readers and draws every part it is given", () => {
    const { container } = renderWithMessages(
      <SiteCareersPreview
        eyebrow="Careers at findsprop"
        headline="Help people find the right home."
        emphasis="right home"
        text="A sentence."
        buttonLabel="See open jobs"
        howWeWork={{
          heading: "How we work",
          points: [{ title: "Start", text: "With the buyer." }],
        }}
        openJobsHeading="Open jobs"
        howToApply={{ heading: "How to apply", steps: [{ title: "Choose a job" }] }}
      />,
    );
    const drawing = container.querySelector('[data-slot="site-careers-preview"]');
    expect(drawing).toHaveAttribute("aria-hidden", "true");
    expect(within(drawing as HTMLElement).getByText("right home").tagName).toBe("EM");
    for (const word of [
      "Careers at findsprop",
      "A sentence.",
      "See open jobs",
      "How we work",
      "Open jobs",
      "How to apply",
      "1. Choose a job",
    ]) {
      expect(drawing).toHaveTextContent(word);
    }
  });

  it("draws only the headline and the arch panel when nothing else is given", () => {
    const { container } = renderWithMessages(<SiteCareersPreview headline="Only this" />);
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelectorAll("ul, ol")).toHaveLength(0);
    expect(container).toHaveTextContent("Only this");
  });

  it("draws the picture when there is one", () => {
    const { container } = renderWithMessages(
      <SiteCareersPreview
        headline="A"
        image={{
          src: "http://127.0.0.1:54321/storage/v1/object/public/site-assets/careers/a.webp",
          alt: "x",
        }}
      />,
    );
    expect(container.querySelector("img")).toHaveAttribute(
      "src",
      "http://127.0.0.1:54321/storage/v1/object/public/site-assets/careers/a.webp",
    );
  });
});

const ITEM_WORDS = {
  row: "Point",
  titleLabel: "Point title",
  textLabel: "Point text",
  add: "Add point",
  remove: "Remove",
  drag: "Drag",
  moveUp: "Move up",
  moveDown: "Move down",
  empty: "No points yet.",
  full: "The list is full.",
};

function ItemsHarness({ start, max = 3 }: { start: CareersItemRow[]; max?: number }) {
  const [items, setItems] = useState(start);
  return (
    <CareersItemsField
      title="Points"
      items={items}
      onChange={setItems}
      max={max}
      limits={{ title: 10, text: 20 }}
      words={ITEM_WORDS}
    />
  );
}

describe("CareersItemsField (WEB-BL-022)", () => {
  const FIRST_ID = "row-first";
  const rows: CareersItemRow[] = [
    { id: FIRST_ID, title: "First", text: "One" },
    { id: "b", title: "Second", text: "Two" },
  ];

  it("names each row and each box by its place, and limits the boxes", () => {
    render(<ItemsHarness start={rows} />);
    expect(screen.getByRole("group", { name: "Points" })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Point 2" })).toBeInTheDocument();
    expect(screen.getByLabelText("Point title 1")).toHaveAttribute("maxlength", "10");
    expect(screen.getByLabelText("Point text 1")).toHaveAttribute("maxlength", "20");
    expect(screen.getAllByText("3 / 20")).toHaveLength(2);
  });

  it("moves, removes and adds rows, and turns Add off when full", async () => {
    render(<ItemsHarness start={rows} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Move down: First" }));
    expect((screen.getByLabelText("Point title 1") as HTMLInputElement).value).toBe("Second");
    await user.click(screen.getByRole("button", { name: "Remove: First" }));
    expect(screen.queryByLabelText("Point title 2")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Add point" }));
    await user.click(screen.getByRole("button", { name: "Add point" }));
    expect(screen.getByRole("button", { name: "Add point" })).toBeDisabled();
    expect(screen.getByText("The list is full.")).toBeInTheDocument();
  });

  it("shows its words when empty and ties a problem to its box", () => {
    const { unmount } = render(<ItemsHarness start={[]} />);
    expect(screen.getByText("No points yet.")).toBeInTheDocument();
    unmount();
    render(
      <CareersItemsField
        title="Points"
        items={rows}
        onChange={vi.fn()}
        max={3}
        limits={{ title: 10, text: 20 }}
        errors={{ [FIRST_ID]: { title: "Too long" } }}
        words={ITEM_WORDS}
      />,
    );
    expect(screen.getByLabelText("Point title 1")).toHaveAccessibleDescription("Too long");
    expect(screen.getByLabelText("Point title 1")).toHaveAttribute("aria-invalid", "true");
  });
});

const PICTURE_WORDS: CareersPictureFieldWords = {
  title: "Picture",
  hint: "A photo.",
  choose: "Choose a picture",
  replace: "Replace picture",
  remove: "Remove picture",
  uploading: "Uploading",
  none: "No picture",
  previewAlt: "The banner picture",
  altLabel: "What the picture shows",
  altHint: "Read aloud.",
};

describe("CareersPictureField (WEB-BL-022)", () => {
  const props = {
    alt: "",
    onAltChange: vi.fn(),
    altMax: 160,
    words: PICTURE_WORDS,
    onFile: vi.fn(),
    onRemove: vi.fn(),
  };

  it("offers to choose a picture and needs no description when there is none", () => {
    render(<CareersPictureField {...props} src="" />);
    expect(screen.getByText("No picture")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Choose a picture" })).toBeEnabled();
    expect(screen.queryByRole("button", { name: "Remove picture" })).toBeNull();
    expect(screen.getByLabelText(/^What the picture shows/)).not.toBeRequired();
  });

  it("offers to replace or remove a picture, shows it and needs its description", () => {
    render(
      <CareersPictureField {...props} alt="The team" src="https://example.supabase.co/a.webp" />,
    );
    expect(screen.getByRole("img", { name: "The team" })).toHaveAttribute(
      "src",
      "https://example.supabase.co/a.webp",
    );
    expect(screen.getByRole("button", { name: "Replace picture" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Remove picture" })).toBeEnabled();
    expect(screen.getByLabelText(/^What the picture shows/)).toBeRequired();
  });

  it("locks everything while a picture is on its way", () => {
    render(
      <CareersPictureField
        {...props}
        state="uploading"
        src="https://example.supabase.co/a.webp"
        alt="x"
      />,
    );
    expect(screen.getByRole("button", { name: "Uploading" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Remove picture" })).toBeNull();
  });

  it("says what went wrong in an alert and ties the description's problem to its box", () => {
    render(
      <CareersPictureField
        {...props}
        src=""
        error="Use a JPEG, PNG or WebP picture."
        altError="This field is required."
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Use a JPEG, PNG or WebP picture.");
    expect(screen.getByLabelText(/^What the picture shows/)).toHaveAccessibleDescription(
      /This field is required\./,
    );
  });
});
