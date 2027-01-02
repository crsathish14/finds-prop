// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithMessages } from "../../../../tests/render-intl";
import en from "@/i18n/messages/en.json";
import type { ProjectFieldName, ProjectFieldValues } from "@/components/domain/project-fields";
import { ProjectWizard, type WizardActions } from "../project-wizard.client";
import { toProjectEditView, type ProjectDbRow, type ProjectEditView } from "../view";

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }));
const notify = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/lib/notify", () => ({ notify }));
vi.mock("@/features/analytics", () => ({ trackAnalyticsEvent: vi.fn() }));

const words = en.builderPortal.postProject;
const form = en.admin.projectForm;
const PROJECT = "00000000-0000-4000-a000-000000000002";
const BUILDER = "00000000-0000-4000-b000-000000000001";

/** What the AI filled across every later step (as the chat, pasted text and a brochure all hand it over). */
const FILLED: Partial<ProjectFieldValues> = {
  projectType: "residential",
  propertyType: "apartment",
  offerType: "sale",
  saleType: "new",
  name: "Kadal Vista",
  city: "Chennai",
  locality: "OMR Navalur",
  price: "7800000",
  priceType: "basic",
  projectStatus: "under_construction",
  possessionDate: "2027-03",
  reraStatus: "registered",
  reraNumber: "TN/29/Building/0123/2026",
  description: "A gated community near the sea.",
};
const MARKS = Object.keys(FILLED) as ProjectFieldName[];

/** The draft as the server stores it after the later steps were saved. */
const stored = (change: Partial<ProjectDbRow> = {}): ProjectEditView =>
  toProjectEditView(
    {
      id: PROJECT,
      name: "Kadal Vista",
      updated_at: "2026-12-23T08:00:00.000Z",
      slug: "kadal-vista-chennai",
      builder_id: BUILDER,
      project_type: "residential",
      property_type: "apartment",
      project_status: "under_construction",
      offer_type: "sale",
      sale_type: "new",
      plot_status: null,
      villa_type: null,
      price: 7800000,
      price_type: "basic",
      area_min_sqft: null,
      area_max_sqft: null,
      bhk_options: [],
      land_area_acres: null,
      possession_date: "2027-03-01",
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
      description: "A gated community near the sea.",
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

const done = {
  ok: true as const,
  data: {
    projectId: PROJECT,
    slug: "kadal-vista-chennai",
    previousSlug: null,
    moderation: "draft",
    previousModeration: null,
  },
};

const actions = {
  create: vi.fn(),
  saveStep: vi.fn(),
  submit: vi.fn(),
  saveAdmin: vi.fn(),
  update: vi.fn(),
} satisfies WizardActions;

const baseProps = {
  actions,
  listHref: "/builder/projects",
  editBase: "/builder/projects",
  mediaBaseUrl: "https://storage.example.test",
};

function openNew(scope: "builder" | "admin" = "builder") {
  renderWithMessages(
    scope === "admin" ? (
      <ProjectWizard
        {...baseProps}
        scope="admin"
        listHref="/admin/projects"
        editBase="/admin/projects"
        builders={[{ id: BUILDER, name: "Kadal Homes", active: true }]}
        project={null}
        initialValues={{ ...FILLED, builderId: BUILDER }}
        checkThis={MARKS}
      />
    ) : (
      <ProjectWizard {...baseProps} project={null} initialValues={FILLED} checkThis={MARKS} />
    ),
  );
}

/** What the draft's own page does after the move: it mounts a new wizard from the stored draft. */
function openDraftAfterMove(project: ProjectEditView, step: string) {
  cleanup();
  renderWithMessages(<ProjectWizard {...baseProps} project={project} requestedStep={step} />);
}

/** The label of a box, as the start of its accessible name (the words have brackets, so they are escaped). */
const labelOf = (label: string) =>
  new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\]/g, (found) => `\\${found}`)}`);

const press = async (name: string | RegExp) => {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name }));
  });
};

/** From the opened wizard to the press that makes the draft (the AI filled both first steps). */
async function continueToTheDraft() {
  await press(words.buttons.continue);
  await press(words.buttons.continue);
}

const stepsSaved = () =>
  actions.saveStep.mock.calls.map((call) => (call[0] as Record<string, unknown>).step);
const saved = (step: string) =>
  actions.saveStep.mock.calls
    .map((call) => call[0] as Record<string, unknown>)
    .find((sent) => sent.step === step);

beforeEach(() => {
  vi.clearAllMocks();
  window.history.replaceState(null, "", "/builder/projects/new");
  actions.create.mockResolvedValue(done);
  actions.saveStep.mockResolvedValue(done);
  actions.saveAdmin.mockResolvedValue(done);
});

describe("IT-project-wizard-carry: AI-filled answers of the later steps survive the move to the draft (ADR-256)", () => {
  it("saves the price, status and details answers when the draft is made, and moves to the price step", async () => {
    openNew();
    await continueToTheDraft();
    expect(actions.create).toHaveBeenCalledTimes(1);
    expect(stepsSaved()).toEqual(["price", "status", "media"]);
    expect(saved("price")).toMatchObject({
      projectId: PROJECT,
      price: "7800000",
      priceType: "basic",
    });
    expect(saved("status")).toMatchObject({
      projectStatus: "under_construction",
      possessionDate: "2027-03",
      reraStatus: "registered",
      reraNumber: "TN/29/Building/0123/2026",
    });
    expect(saved("media")).toMatchObject({ description: "A gated community near the sea." });
    expect(router.replace).toHaveBeenCalledWith(`/builder/projects/${PROJECT}?step=price`);
  });

  it("opens the draft's wizard with the answers in their boxes, still marked Check this", async () => {
    openNew();
    await continueToTheDraft();
    openDraftAfterMove(stored(), "price");
    expect(screen.getByRole("heading", { name: words.price.title })).toBeVisible();
    expect(screen.getByLabelText(labelOf(form.fields.price))).toHaveValue("7800000");
    expect(screen.getByText(words.ai.check.title)).toBeVisible();
    // The marks are used once: another visit to the draft shows no note.
    openDraftAfterMove(stored(), "price");
    expect(screen.queryByText(words.ai.check.title)).toBeNull();
  });

  it("saves the later answers on Save and exit too, and goes to the list", async () => {
    openNew();
    await press(words.buttons.continue);
    await press(words.buttons.saveExit);
    expect(actions.create).toHaveBeenCalledTimes(1);
    expect(stepsSaved()).toEqual(["price", "status", "media"]);
    expect(router.push).toHaveBeenCalledWith("/builder/projects");
    expect(router.replace).not.toHaveBeenCalled();
    expect(notify.success).toHaveBeenCalled();
  });

  it("does the same for the admin: the builder is named, the steps are saved, the admin's address opens", async () => {
    openNew("admin");
    await press(words.buttons.continue); // who is it for (already chosen)
    await continueToTheDraft();
    expect(actions.create).toHaveBeenCalledWith(expect.objectContaining({ builderId: BUILDER }));
    expect(stepsSaved()).toEqual(["price", "status", "media"]);
    expect(router.replace).toHaveBeenCalledWith(`/admin/projects/${PROJECT}?step=price`);
  });

  it("does not lose the other answers when the server refuses one step, and shows it on its box", async () => {
    actions.saveStep.mockImplementation(async (input: Record<string, unknown>) =>
      input.step === "price"
        ? {
            ok: false,
            code: "VALIDATION",
            fieldErrors: { priceType: [{ key: "validation.invalid" }] },
          }
        : done,
    );
    openNew();
    await continueToTheDraft();
    // Every step was tried: the refusal of one stops nothing.
    expect(stepsSaved()).toEqual(["price", "status", "media"]);
    expect(router.replace).toHaveBeenCalledWith(`/builder/projects/${PROJECT}?step=price`);

    // The server stored the other steps but nothing of the price step.
    openDraftAfterMove(stored({ price: null, price_type: null }), "price");
    expect(screen.getByLabelText(labelOf(form.fields.price))).toHaveValue("7800000");
    expect(screen.getAllByText(en.validation.invalid).length).toBeGreaterThan(0);
    expect(screen.getByText(words.ai.check.title)).toBeVisible();

    // The person is not stuck: Continue tries the step again (it was kept as unsaved).
    actions.saveStep.mockClear();
    actions.saveStep.mockResolvedValue(done);
    await press(words.buttons.continue);
    expect(actions.saveStep).toHaveBeenCalledWith(
      expect.objectContaining({ projectId: PROJECT, step: "price", price: "7800000" }),
    );
    expect(screen.getByRole("heading", { name: words.status.title })).toBeVisible();
  });

  it("opens the refused step first, even when it is not the first one", async () => {
    actions.saveStep.mockImplementation(async (input: Record<string, unknown>) =>
      input.step === "status"
        ? {
            ok: false,
            code: "VALIDATION",
            fieldErrors: { reraNumber: [{ key: "validation.reraFormat" }] },
          }
        : done,
    );
    openNew();
    await continueToTheDraft();
    expect(router.replace).toHaveBeenCalledWith(`/builder/projects/${PROJECT}?step=status`);
    openDraftAfterMove(stored({ rera_number: null }), "status");
    expect(screen.getByLabelText(labelOf(form.fields.reraNumber))).toHaveValue(
      "TN/29/Building/0123/2026",
    );
    expect(screen.getAllByText(en.validation.reraFormat).length).toBeGreaterThan(0);
  });

  it("keeps the refused answers on Save and exit from a new project: it opens the draft instead of leaving", async () => {
    actions.saveStep.mockImplementation(async (input: Record<string, unknown>) =>
      input.step === "price"
        ? { ok: false, code: "VALIDATION", fieldErrors: { price: [{ key: "validation.invalid" }] } }
        : done,
    );
    openNew();
    await press(words.buttons.continue);
    await press(words.buttons.saveExit);
    expect(stepsSaved()).toEqual(["price", "status", "media"]);
    expect(router.push).not.toHaveBeenCalled();
    expect(router.replace).toHaveBeenCalledWith(`/builder/projects/${PROJECT}?step=price`);
  });

  it("goes on to the draft when a save fails for a reason that is not about a box, and saves it again later", async () => {
    actions.saveStep.mockImplementation(async (input: Record<string, unknown>) =>
      input.step === "media" ? { ok: false, code: "UPSTREAM_FAILED" } : done,
    );
    openNew();
    await continueToTheDraft();
    expect(notify.error).toHaveBeenCalledTimes(1);
    expect(router.replace).toHaveBeenCalledWith(`/builder/projects/${PROJECT}?step=media`);
    openDraftAfterMove(stored({ description: null }), "media");
    expect(screen.getByLabelText(labelOf(form.fields.description))).toHaveValue(
      "A gated community near the sea.",
    );
    actions.saveStep.mockClear();
    actions.saveStep.mockResolvedValue(done);
    await press(words.buttons.saveExit);
    expect(stepsSaved()).toContain("media");
  });
});
