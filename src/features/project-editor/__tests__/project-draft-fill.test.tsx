// @vitest-environment jsdom
import { act, fireEvent, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithMessages } from "../../../../tests/render-intl";
import en from "@/i18n/messages/en.json";
import type { AiFillConfig } from "../ai-fill-runner.client";
import { ProjectWizard, type WizardActions } from "../project-wizard.client";
import { toProjectEditView, type ProjectDbRow, type ProjectEditView } from "../view";

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }));
const track = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/lib/notify", () => ({ notify: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/features/analytics", () => ({ trackAnalyticsEvent: track }));

const words = en.builderPortal.postProject;
const ai = words.ai;
const PROJECT = "00000000-0000-4000-a000-000000000001";

const stored = (change: Partial<ProjectDbRow> = {}): ProjectEditView =>
  toProjectEditView(
    {
      id: PROJECT,
      name: "Kadal Vista",
      updated_at: "2026-12-01T08:00:00.000Z",
      slug: "kadal-vista-chennai",
      builder_id: "00000000-0000-4000-b000-000000000001",
      project_type: "residential",
      property_type: "apartment",
      project_status: "ready_to_move",
      offer_type: null,
      sale_type: "new",
      plot_status: null,
      villa_type: null,
      price: 7800000,
      price_type: "basic",
      area_min_sqft: null,
      area_max_sqft: null,
      bhk_options: [2, 3],
      land_area_acres: null,
      possession_date: null,
      contact_phone: null,
      city: "Chennai",
      locality: "OMR Navalur",
      address: null,
      latitude: null,
      longitude: null,
      advantages: [],
      nearby: [],
      rera_applicable: true,
      rera_status: "registered",
      rera_number: "TN/29/Building/0123/2026",
      rera_not_applicable_reason: null,
      description: "A gated community.",
      specifications: null,
      amenities: [],
      seo_title: null,
      seo_description: null,
      images: [],
      floor_plans: [],
      elevations: [],
      plot_images: [],
      videos: [],
      brochure_path: null,
      form_id: null,
      moderation: "draft",
      published: false,
      featured: false,
      rejection_reason: null,
      ...change,
    },
    [],
  );

const actions = {
  create: vi.fn(),
  saveStep: vi.fn(),
  submit: vi.fn(),
  saveAdmin: vi.fn(),
  update: vi.fn(),
} satisfies WizardActions;
const fill = vi.fn();
const fillPdf = vi.fn();
const storage = { upload: vi.fn(), remove: vi.fn() };
/** The preparing step has its own tests (brochure-shrink.test.ts): here the file passes through, with its words. */
const prepare = vi.fn(async (file: File) => ({
  ok: true as const,
  file,
  text: "Kadal Vista, price 90 lakh",
  shrunk: false,
}));

const config = (withPdf = false): AiFillConfig => ({
  fill,
  textMin: 20,
  textMax: 8000,
  perDay: 10,
  ...(withPdf
    ? {
        fillPdf,
        uploadFolder: "00000000-0000-4000-a000-000000000009",
        pdfMaxBytes: 1024,
        pdfMaxPages: 30,
        pdfSourceMaxBytes: 1024,
        prepare,
        uploadStorage: storage,
      }
    : {}),
});

function open(project: ProjectEditView, aiFill?: AiFillConfig) {
  renderWithMessages(
    <ProjectWizard
      project={project}
      requestedStep="type"
      actions={actions}
      listHref="/builder/projects"
      editBase="/builder/projects"
      mediaBaseUrl="https://storage.example.test"
      {...(aiFill ? { aiFill } : {})}
    />,
  );
}

const press = async (name: string | RegExp) => {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name }));
  });
};
const typeText = (text: string) =>
  fireEvent.change(screen.getByLabelText(ai.start.paste.label), { target: { value: text } });
const filled = (values: Record<string, unknown>) => ({
  ok: true as const,
  data: { status: "filled" as const, values, marks: Object.keys(values) },
});

beforeEach(() => {
  vi.clearAllMocks();
  window.history.replaceState(null, "", "/builder/projects/" + PROJECT + "?step=type");
  actions.saveStep.mockResolvedValue({
    ok: true,
    data: {
      projectId: PROJECT,
      slug: "kadal-vista-chennai",
      previousSlug: null,
      moderation: "draft",
      previousModeration: null,
    },
  });
});

describe("UT-check-words: the 'check this' words fit text, brochure and chat alike", () => {
  it("do not name one source", () => {
    for (const text of [ai.check.text, ai.check.reviewTitle, ai.check.reviewText]) {
      expect(text).not.toMatch(/your text|brochure|chat/i);
    }
  });
});

describe("IT-project-draft-fill: fill from text or brochure on a draft (builder posting plan section 4)", () => {
  it("shows the link on step 1 of a draft when the AI is on, and nowhere else", () => {
    open(stored(), config());
    expect(screen.getByRole("button", { name: ai.draft.open })).toBeVisible();
  });

  it("shows nothing when the AI is off, or for a project that was already sent", () => {
    open(stored());
    expect(screen.queryByRole("button", { name: ai.draft.open })).toBeNull();
    open(stored({ moderation: "approved", published: true }), config());
    expect(screen.queryByRole("button", { name: ai.draft.open })).toBeNull();
  });

  it("fills only the empty boxes, marks them, and says what it left alone", async () => {
    fill.mockResolvedValue(
      filled({ price: "9000000", description: "New text from the AI.", amenities: ["Lift"] }),
    );
    open(stored({ description: null, amenities: [] }), config());
    await press(ai.draft.open);
    typeText("Kadal Vista apartments in Chennai, price 90 lakh");
    await press(ai.draft.pasteButton);
    expect(fill).toHaveBeenCalledWith({ text: "Kadal Vista apartments in Chennai, price 90 lakh" });
    // Two empty boxes were filled; the price was already 7800000 and is not changed.
    expect(screen.getByText("We filled 2 empty boxes")).toBeVisible();
    expect(screen.getByText("1 answer you already had was not changed.")).toBeVisible();
    expect(track).toHaveBeenCalledWith("builder_ai_fill_draft", { boxes: 2, kept: 1 });
    // The panel is closed again.
    expect(screen.queryByLabelText(ai.start.paste.label)).toBeNull();
  });

  it("saves the steps that got new answers with the filled values, and not the price it kept", async () => {
    fill.mockResolvedValue(filled({ price: "9000000", description: "New text from the AI." }));
    open(stored({ description: null }), config());
    await press(ai.draft.open);
    typeText("Kadal Vista apartments in Chennai, price 90 lakh");
    await press(ai.draft.pasteButton);
    await press(words.buttons.saveExit);
    const sentByStep = Object.fromEntries(
      actions.saveStep.mock.calls.map(([sent]) => [
        (sent as { step: string }).step,
        sent as Record<string, unknown>,
      ]),
    );
    expect(sentByStep.media).toMatchObject({ description: "New text from the AI." });
    expect(sentByStep.price).toBeUndefined();
  });

  it("says so when there is nothing new to fill, and changes nothing", async () => {
    fill.mockResolvedValue(filled({ price: "9000000", name: "Other" }));
    open(stored(), config());
    await press(ai.draft.open);
    typeText("Kadal Vista apartments in Chennai, price 90 lakh");
    await press(ai.draft.pasteButton);
    expect(screen.getByText(ai.draft.nothingNew.title)).toBeVisible();
    expect(screen.queryByText(ai.check.title)).toBeNull();
  });

  it("keeps the text and says calmly when the AI could not read it", async () => {
    fill.mockResolvedValue({ ok: false, code: "UPSTREAM_FAILED" });
    open(stored(), config());
    await press(ai.draft.open);
    typeText("Kadal Vista apartments in Chennai, price 90 lakh");
    await press(ai.draft.pasteButton);
    expect(screen.getByText(ai.start.failed.title)).toBeVisible();
    expect(screen.getByLabelText(ai.start.paste.label)).toHaveValue(
      "Kadal Vista apartments in Chennai, price 90 lakh",
    );
  });

  it("offers the brochure only when its action and the temporary folder are given", async () => {
    open(stored(), config());
    await press(ai.draft.open);
    expect(screen.queryByRole("radio", { name: new RegExp(ai.start.upload.title) })).toBeNull();
  });

  it("reads a brochure into the empty boxes", async () => {
    storage.upload.mockResolvedValue(true);
    fillPdf.mockResolvedValue(filled({ description: "From the brochure." }));
    open(stored({ description: null }), config(true));
    await press(ai.draft.open);
    fireEvent.click(screen.getByRole("radio", { name: new RegExp(ai.start.upload.title) }));
    const file = new File(["%PDF-1.4"], "brochure.pdf", { type: "application/pdf" });
    fireEvent.change(document.querySelector('input[type="file"]') as HTMLInputElement, {
      target: { files: [file] },
    });
    await press(ai.draft.uploadButton);
    expect(storage.upload).toHaveBeenCalledTimes(1);
    expect(fillPdf).toHaveBeenCalledTimes(1);
    expect(fillPdf).toHaveBeenCalledWith({
      path: expect.stringMatching(/\.pdf$/u),
      text: "Kadal Vista, price 90 lakh",
    });
    expect(screen.getByText("We filled 1 empty box")).toBeVisible();
  });
});
