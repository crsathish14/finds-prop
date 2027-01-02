// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithMessages } from "../../../../tests/render-intl";
import { changeField } from "../../../../tests/select";
import en from "@/i18n/messages/en.json";
import { ProjectWizard, type WizardActions } from "../project-wizard.client";
import { toProjectEditView, type ProjectDbRow, type ProjectEditView } from "../view";

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }));
const notify = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
const track = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/lib/notify", () => ({ notify }));
vi.mock("@/features/analytics", () => ({ trackAnalyticsEvent: track }));

const words = en.builderPortal.postProject;
const form = en.admin.projectForm;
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

const done = (moderation = "draft") => ({
  ok: true as const,
  data: {
    projectId: PROJECT,
    slug: "kadal-vista-chennai",
    previousSlug: null,
    moderation,
    previousModeration: null,
  },
});

const actions = {
  create: vi.fn(),
  saveStep: vi.fn(),
  submit: vi.fn(),
  saveAdmin: vi.fn(),
  update: vi.fn(),
} satisfies WizardActions;

function open(project: ProjectEditView | null, requestedStep?: string) {
  renderWithMessages(
    <ProjectWizard
      project={project}
      {...(requestedStep ? { requestedStep } : {})}
      actions={actions}
      listHref="/builder/projects"
      editBase="/builder/projects"
      mediaBaseUrl="https://storage.example.test"
    />,
  );
}

const press = async (name: string | RegExp) => {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name }));
  });
};

const heading = (title: string) => screen.getByRole("heading", { name: title });

beforeEach(() => {
  vi.clearAllMocks();
  window.history.replaceState(null, "", "/builder/projects/new");
  actions.create.mockResolvedValue(done());
  actions.saveStep.mockResolvedValue(done());
  actions.submit.mockResolvedValue({ ok: true, data: { projectId: PROJECT, slug: "kadal" } });
  actions.saveAdmin.mockResolvedValue(done());
  actions.update.mockResolvedValue(done("pending"));
});

describe("IT-project-wizard: a new project (builder posting plan PR 5)", () => {
  it("starts on step 1 with the steps listed and no admin step", () => {
    open(null);
    expect(heading(words.type.title)).toBeVisible();
    expect(
      screen.getByText(
        words.shell.progress
          .replace("{current}", "1")
          .replace("{total}", "6")
          .replace("{name}", words.steps.type.title),
      ),
    ).toBeVisible();
    expect(screen.queryByText(words.steps.admin.title)).toBeNull();
  });

  it("says what is missing on step 1 and goes no further", async () => {
    open(null);
    await press(words.buttons.continue);
    expect(screen.getByText(form.problems.projectType)).toBeVisible();
    expect(heading(words.type.title)).toBeVisible();
    expect(actions.create).not.toHaveBeenCalled();
  });

  it("holds step 1 in the browser, then makes the draft on Continue of step 2 with both steps' boxes and one key", async () => {
    open(null);
    fireEvent.click(screen.getByRole("radio", { name: /^Residential/ }));
    fireEvent.click(await screen.findByRole("radio", { name: /^Apartment/ }));
    fireEvent.click(screen.getByRole("radio", { name: /^New project/ }));
    await press(words.buttons.continue);
    expect(actions.create).not.toHaveBeenCalled();
    expect(heading(words.place.title)).toBeVisible();
    expect(window.location.search).toBe("?step=place");

    // Continue with nothing typed names the three boxes the database needs.
    await press(words.buttons.continue);
    expect(screen.getByText(form.problems.name)).toBeVisible();
    expect(screen.getByText(form.problems.city)).toBeVisible();
    expect(screen.getByText(form.problems.locality)).toBeVisible();
    expect(actions.create).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(new RegExp(`^${form.fields.name}`)), {
      target: { value: "Kadal Vista" },
    });
    await changeField(screen.getByLabelText(new RegExp(`^${form.fields.city}`)), "Chennai");
    fireEvent.change(screen.getByLabelText(new RegExp(`^${form.fields.locality}`)), {
      target: { value: "OMR Navalur" },
    });
    await press(words.buttons.continue);
    expect(actions.create).toHaveBeenCalledTimes(1);
    const sent = actions.create.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(sent).toMatchObject({
      projectType: "residential",
      propertyType: "apartment",
      saleType: "new",
      name: "Kadal Vista",
      city: "Chennai",
      locality: "OMR Navalur",
    });
    expect(sent.idempotencyKey).toMatch(/^[0-9a-f-]{36}$/);
    expect(sent).not.toHaveProperty("price");
    // A project filled by hand has nothing on the later steps, so no step is saved after the draft is made.
    expect(actions.saveStep).not.toHaveBeenCalled();
    expect(router.replace).toHaveBeenCalledWith(`/builder/projects/${PROJECT}?step=price`);
    expect(track).toHaveBeenCalledWith("builder_project_draft_created", {});
  });

  it("says the draft limit is reached and keeps what was typed", async () => {
    actions.create.mockResolvedValue({ ok: false, code: "FORBIDDEN", reason: "DRAFT_LIMIT" });
    open(null);
    fireEvent.click(screen.getByRole("radio", { name: /^Residential/ }));
    fireEvent.click(await screen.findByRole("radio", { name: /^Apartment/ }));
    fireEvent.click(screen.getByRole("radio", { name: /^New project/ }));
    await press(words.buttons.continue);
    fireEvent.change(screen.getByLabelText(new RegExp(`^${form.fields.name}`)), {
      target: { value: "Kadal Vista" },
    });
    await changeField(screen.getByLabelText(new RegExp(`^${form.fields.city}`)), "Chennai");
    fireEvent.change(screen.getByLabelText(new RegExp(`^${form.fields.locality}`)), {
      target: { value: "OMR Navalur" },
    });
    await press(words.buttons.continue);
    expect(screen.getByText(words.draftLimit.title.replace("{count}", "2"))).toBeVisible();
    expect(screen.getByLabelText(new RegExp(`^${form.fields.name}`))).toHaveValue("Kadal Vista");
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("has Back to the first step and no Save and exit before the draft exists", async () => {
    open(null);
    expect(screen.queryByRole("button", { name: words.buttons.saveExit })).toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: /^Residential/ }));
    fireEvent.click(await screen.findByRole("radio", { name: /^Apartment/ }));
    fireEvent.click(screen.getByRole("radio", { name: /^New project/ }));
    await press(words.buttons.continue);
    expect(screen.getByRole("button", { name: words.buttons.saveExit })).toBeInTheDocument();
    await press(words.buttons.back);
    expect(heading(words.type.title)).toBeVisible();
  });
});

describe("IT-project-wizard: asking before an answer empties others", () => {
  it("asks first when a new kind of project drops the BHK options, and keeps them on Keep it", async () => {
    open(stored({ moderation: "approved" }), "type");
    fireEvent.click(screen.getByRole("radio", { name: /^Plot/ }));
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText(words.typeChange.title)).toBeVisible();
    expect(within(dialog).getByText(/the BHK options you entered/)).toBeVisible();
    fireEvent.click(within(dialog).getByRole("button", { name: words.typeChange.cancel }));
    expect(screen.getByRole("radio", { name: /^Apartment/ })).toBeChecked();
  });

  it("changes the answer when the person agrees", async () => {
    open(stored({ moderation: "approved" }), "type");
    fireEvent.click(screen.getByRole("radio", { name: /^Plot/ }));
    const dialog = await screen.findByRole("alertdialog");
    fireEvent.click(within(dialog).getByRole("button", { name: words.typeChange.confirm }));
    await waitFor(() => expect(screen.getByRole("radio", { name: /^Plot/ })).toBeChecked());
  });
});

describe("IT-project-wizard: a draft", () => {
  it("saves the step's own boxes with Continue and opens the next step", async () => {
    open(stored(), "price");
    expect(heading(words.price.title)).toBeVisible();
    await press(words.buttons.continue);
    expect(actions.saveStep).toHaveBeenCalledTimes(1);
    const sent = actions.saveStep.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(sent).toMatchObject({
      projectId: PROJECT,
      step: "price",
      price: "7800000",
      priceType: "basic",
    });
    expect(sent).not.toHaveProperty("name");
    expect(heading(words.status.title)).toBeVisible();
    expect(window.location.search).toBe("?step=status");
  });

  it("stays on the step and puts the server's complaint on the box", async () => {
    actions.saveStep.mockResolvedValue({
      ok: false,
      code: "VALIDATION",
      fieldErrors: { price: [{ key: "validation.invalid" }] },
    });
    open(stored(), "price");
    await press(words.buttons.continue);
    expect(heading(words.price.title)).toBeVisible();
    expect(screen.getAllByText(en.validation.invalid).length).toBeGreaterThan(0);
  });

  it("opens on the first step with something missing when the address names no step", () => {
    open(stored({ price: null, price_type: null }));
    expect(heading(words.price.title)).toBeVisible();
  });

  it("saves the step and goes to the list on Save and exit", async () => {
    open(stored(), "status");
    await press(words.buttons.saveExit);
    expect(actions.saveStep).toHaveBeenCalledWith(
      expect.objectContaining({ projectId: PROJECT, step: "status" }),
    );
    expect(router.push).toHaveBeenCalledWith("/builder/projects");
    expect(notify.success).toHaveBeenCalled();
  });

  it("sends a complete draft from the review and goes to the list", async () => {
    open(stored(), "review");
    expect(screen.getByText(words.review.readyTitle)).toBeVisible();
    expect(screen.getByRole("button", { name: words.buttons.send })).toBeInTheDocument();
    expect(screen.queryByText(words.review.reapproval.title)).toBeNull();
    await press(words.buttons.send);
    expect(actions.submit).toHaveBeenCalledWith({ projectId: PROJECT });
    expect(router.push).toHaveBeenCalledWith("/builder/projects");
    expect(track).toHaveBeenCalledWith("builder_project_sent", { mode: "draft" });
  });

  it("lists what is missing on the review, and Fix this opens that step and Continue comes back", async () => {
    open(stored({ rera_number: null }), "review");
    expect(screen.getByText(words.review.problemsTitle)).toBeVisible();
    expect(screen.getByText(new RegExp(form.problems.reraNumber))).toBeVisible();
    await press(words.buttons.send);
    expect(actions.submit).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /^Fix this/ }));
    expect(heading(words.status.title)).toBeVisible();
    fireEvent.change(screen.getByLabelText(new RegExp(`^${form.fields.reraNumber}`)), {
      target: { value: "TN/29/Building/0123/2026" },
    });
    await press(words.buttons.continue);
    expect(actions.saveStep).toHaveBeenCalledWith(
      expect.objectContaining({ step: "status", reraNumber: "TN/29/Building/0123/2026" }),
    );
    expect(heading(words.review.title)).toBeVisible();
    expect(screen.getByText(words.review.readyTitle)).toBeVisible();
  });

  it("saves a step that was left with Back before it sends", async () => {
    open(stored(), "status");
    await press(words.buttons.back);
    expect(actions.saveStep).not.toHaveBeenCalled();
    await act(async () => {
      window.history.pushState(null, "", "?step=review");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    await press(words.buttons.send);
    expect(actions.saveStep).toHaveBeenCalledWith(expect.objectContaining({ step: "status" }));
    expect(actions.submit).toHaveBeenCalled();
  });

  it("keeps the answers and says so when sending fails", async () => {
    actions.submit.mockResolvedValue({ ok: false, code: "UPSTREAM_FAILED" });
    open(stored(), "review");
    await press(words.buttons.send);
    expect(screen.getByText(words.sendFailed.title)).toBeVisible();
    expect(router.push).not.toHaveBeenCalled();
    expect(notify.error).toHaveBeenCalled();
  });

  it("follows the Back button of the browser from one step to another", async () => {
    open(stored(), "price");
    await press(words.buttons.continue);
    expect(heading(words.status.title)).toBeVisible();
    await act(async () => {
      window.history.replaceState(null, "", "?step=price");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    expect(heading(words.price.title)).toBeVisible();
  });
});

describe("IT-project-wizard: a project that was sent", () => {
  const sent = () => stored({ moderation: "approved", published: true });

  it("holds the changes, offers no Save and exit, and says on the review that a change goes back for approval", async () => {
    open(sent(), "price");
    expect(screen.getByRole("heading", { name: words.shell.editTitle })).toBeVisible();
    expect(screen.queryByRole("button", { name: words.buttons.saveExit })).toBeNull();
    await press(words.buttons.continue);
    expect(actions.saveStep).not.toHaveBeenCalled();
    expect(heading(words.status.title)).toBeVisible();
    await act(async () => {
      window.history.pushState(null, "", "?step=review");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    expect(screen.getByText(words.review.reapproval.title)).toBeVisible();
  });

  it("saves everything once, with the project's own page address, and goes to the list", async () => {
    open(sent(), "review");
    await press(words.buttons.send);
    expect(actions.update).toHaveBeenCalledTimes(1);
    const payload = actions.update.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(payload).toMatchObject({
      projectId: PROJECT,
      name: "Kadal Vista",
      slug: "kadal-vista-chennai",
      price: "7800000",
      reraNumber: "TN/29/Building/0123/2026",
      images: [],
      brochure: null,
    });
    expect(payload).not.toHaveProperty("builderId");
    expect(actions.submit).not.toHaveBeenCalled();
    expect(router.push).toHaveBeenCalledWith("/builder/projects");
    expect(track).toHaveBeenCalledWith("builder_project_sent", { mode: "edit" });
  });
});

describe("IT-project-wizard: what is sent to analytics", () => {
  it("sends the step names and counts only, never what was typed", async () => {
    open(stored({ name: "Secret Name" }), "place");
    await press(words.buttons.continue);
    for (const call of track.mock.calls) {
      expect(JSON.stringify(call)).not.toContain("Secret Name");
      expect(JSON.stringify(call)).not.toContain("OMR Navalur");
    }
    expect(track).toHaveBeenCalledWith("builder_project_step", { step: "place", mode: "draft" });
  });
});

describe("IT-project-wizard: the admin working on a builder's project (ADR-256)", () => {
  const BUILDER = "00000000-0000-4000-b000-000000000001";
  const builders = [
    { id: BUILDER, name: "Kadal Homes", active: true },
    { id: "00000000-0000-4000-b000-000000000002", name: "Other Builders", active: true },
  ];
  const forms = [{ id: "00000000-0000-4000-c000-000000000001", name: "Launch form" }];

  function openAdmin(project: ProjectEditView | null, requestedStep?: string) {
    renderWithMessages(
      <ProjectWizard
        scope="admin"
        project={project}
        {...(requestedStep ? { requestedStep } : {})}
        builders={builders}
        forms={forms}
        actions={actions}
        listHref="/admin/projects"
        editBase="/admin/projects"
        mediaBaseUrl="https://storage.example.test"
      />,
    );
  }

  it("starts a new project with who it is for, then gives the type step", async () => {
    openAdmin(null);
    expect(heading(words.admin.startTitle)).toBeVisible();
    expect(screen.queryByRole("button", { name: words.buttons.saveExit })).toBeNull();
    await press(words.buttons.continue);
    expect(screen.getByText(form.problems.builder)).toBeVisible();
    await changeField(
      screen.getByRole("combobox", { name: new RegExp(`^${form.fields.builder}`) }),
      BUILDER,
    );
    await press(words.buttons.continue);
    expect(heading(words.type.title)).toBeVisible();
    expect(
      screen.getByText(words.admin.bannerTitle.replace("{builder}", "Kadal Homes")),
    ).toBeVisible();
    await press(words.buttons.back);
    expect(heading(words.admin.startTitle)).toBeVisible();
  });

  it("names the builder when the draft is made, and has the Admin step before the review", async () => {
    actions.create.mockResolvedValue(done());
    openAdmin(null);
    await changeField(
      screen.getByRole("combobox", { name: new RegExp(`^${form.fields.builder}`) }),
      BUILDER,
    );
    await press(words.buttons.continue);
    fireEvent.click(screen.getByRole("radio", { name: /^Residential/ }));
    fireEvent.click(await screen.findByRole("radio", { name: /^Apartment/ }));
    fireEvent.click(screen.getByRole("radio", { name: /^New project/ }));
    await press(words.buttons.continue);
    fireEvent.change(screen.getByLabelText(new RegExp(`^${form.fields.name}`)), {
      target: { value: "Kadal Vista" },
    });
    await changeField(screen.getByLabelText(new RegExp(`^${form.fields.city}`)), "Chennai");
    fireEvent.change(screen.getByLabelText(new RegExp(`^${form.fields.locality}`)), {
      target: { value: "OMR Navalur" },
    });
    await press(words.buttons.continue);
    expect(actions.create).toHaveBeenCalledWith(
      expect.objectContaining({ builderId: BUILDER, name: "Kadal Vista" }),
    );
    expect(router.replace).toHaveBeenCalledWith(`/admin/projects/${PROJECT}?step=price`);
  });

  it("opens the Admin step with the page address, the enquiry form and no price trends on a draft with an id", async () => {
    openAdmin(stored(), "admin");
    expect(heading(words.admin.title)).toBeVisible();
    expect(screen.getByLabelText(new RegExp(`^${form.fields.slug}`))).toHaveValue(
      "kadal-vista-chennai",
    );
    expect(screen.getByText(form.enquiry.title)).toBeVisible();
  });

  const typeTitle = (value: string) => {
    fireEvent.change(screen.getByLabelText(new RegExp(`^${form.fields.seoTitle}`)), {
      target: { value },
    });
  };

  it("saves the Admin step's boxes on Continue, on a draft that is not complete", async () => {
    // No price and no status yet: the whole form would refuse this draft.
    openAdmin(stored({ price: null, price_type: null, project_status: null }), "admin");
    typeTitle("Kadal Vista in Chennai");
    await press(words.buttons.continue);
    expect(actions.saveAdmin).toHaveBeenCalledTimes(1);
    expect(actions.saveAdmin.mock.calls[0]?.[0]).toMatchObject({
      projectId: PROJECT,
      slug: "kadal-vista-chennai",
      seoTitle: "Kadal Vista in Chennai",
      formId: "",
      priceTrends: [],
    });
    expect(actions.update).not.toHaveBeenCalled();
    expect(heading(words.review.title)).toBeVisible();
  });

  it("does not call the server on Continue when the Admin step was not touched", async () => {
    openAdmin(stored(), "admin");
    await press(words.buttons.continue);
    expect(actions.saveAdmin).not.toHaveBeenCalled();
    expect(heading(words.review.title)).toBeVisible();
  });

  it("stays on the Admin step and shows the server's complaint when the address is taken", async () => {
    actions.saveAdmin.mockResolvedValue({
      ok: false,
      code: "VALIDATION",
      message: "taken",
      fieldErrors: { slug: [{ key: "validation.slugTaken" }] },
    });
    openAdmin(stored(), "admin");
    fireEvent.change(screen.getByLabelText(new RegExp(`^${form.fields.slug}`)), {
      target: { value: "taken-address" },
    });
    await press(words.buttons.continue);
    expect(heading(words.admin.title)).toBeVisible();
    expect(actions.saveAdmin).toHaveBeenCalledTimes(1);
    // Touched stays true, so a second try sends it again.
    await press(words.buttons.continue);
    expect(actions.saveAdmin).toHaveBeenCalledTimes(2);
  });

  it("saves the Admin step's boxes at Save and exit, on a draft that is not complete", async () => {
    openAdmin(stored({ price: null, price_type: null }), "admin");
    typeTitle("Kadal Vista in Chennai");
    await press(words.buttons.saveExit);
    expect(actions.saveAdmin.mock.calls[0]?.[0]).toMatchObject({
      seoTitle: "Kadal Vista in Chennai",
    });
    expect(actions.update).not.toHaveBeenCalled();
    expect(router.push).toHaveBeenCalledWith("/admin/projects");
  });

  it("keeps the Admin step's boxes when they are left with Back, and saves them at Save and exit", async () => {
    openAdmin(stored({ price: null, price_type: null }), "admin");
    typeTitle("Kadal Vista in Chennai");
    await press(words.buttons.back);
    expect(actions.saveAdmin).not.toHaveBeenCalled();
    await press(words.buttons.saveExit);
    expect(actions.saveAdmin.mock.calls[0]?.[0]).toMatchObject({
      seoTitle: "Kadal Vista in Chennai",
    });
  });

  it("does not save the Admin step's boxes again at Send, once Continue saved them", async () => {
    actions.submit.mockResolvedValue({ ok: true, data: { projectId: PROJECT, slug: "x" } });
    openAdmin(stored(), "admin");
    typeTitle("Kadal Vista in Chennai");
    await press(words.buttons.continue);
    await press(words.buttons.send);
    expect(actions.saveAdmin).toHaveBeenCalledTimes(1);
    expect(actions.update).not.toHaveBeenCalled();
    expect(actions.submit).toHaveBeenCalledWith({ projectId: PROJECT });
    expect(router.push).toHaveBeenCalledWith("/admin/projects");
  });

  it("does not save the Admin step when it was not touched", async () => {
    actions.submit.mockResolvedValue({ ok: true, data: { projectId: PROJECT, slug: "x" } });
    openAdmin(stored(), "review");
    await press(words.buttons.send);
    expect(actions.update).not.toHaveBeenCalled();
    expect(actions.saveAdmin).not.toHaveBeenCalled();
    expect(actions.submit).toHaveBeenCalled();
  });

  it("saves a project that was sent with one whole-form save, says Save project and no approval warning", async () => {
    actions.update.mockResolvedValue(done("approved"));
    openAdmin(stored({ moderation: "approved", published: true }), "review");
    expect(screen.queryByText(words.review.reapproval.title)).toBeNull();
    await press(form.save.save);
    expect(actions.update).toHaveBeenCalledTimes(1);
    expect(actions.update.mock.calls[0]?.[0]).toMatchObject({ projectId: PROJECT, formId: "" });
    expect(actions.submit).not.toHaveBeenCalled();
    expect(notify.success).toHaveBeenCalledWith(form.toast.saved.title, expect.anything());
  });
});
