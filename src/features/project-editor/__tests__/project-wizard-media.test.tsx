// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import { pictureFile } from "../../../../tests/image-files";
import { renderWithMessages } from "../../../../tests/render-intl";
import { changeField } from "../../../../tests/select";
import en from "@/i18n/messages/en.json";
import type { MediaStorage } from "../media-storage";
import { ProjectWizard, type WizardActions } from "../project-wizard.client";
import { toProjectEditView, type ProjectDbRow, type ProjectEditView } from "../view";

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }));
const notify = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/lib/notify", () => ({ notify }));
vi.mock("@/features/analytics", () => ({ trackAnalyticsEvent: vi.fn() }));
// A stand-in for the browser's own decoding and encoding: a picture "weighs" 100,000 bytes times the quality it is saved at.
vi.mock("@/lib/image-browser", () => ({
  browserImageDeps: {
    decode: async () => ({ width: 100, height: 100, close: () => undefined }),
    encode: async (_picture: unknown, _size: unknown, type: string, quality: number) =>
      new Blob([new Uint8Array(Math.round(quality * 100_000))], { type }),
  },
}));

const words = en.builderPortal.postProject;
const form = en.admin.projectForm;
const PROJECT = "00000000-0000-4000-a000-000000000001";
const FRONT = `${PROJECT}/3f2a9c1b-front-view.jpg`;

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
  update: vi.fn(),
} satisfies WizardActions;

function fakeStorage(uploads: boolean | (() => Promise<boolean>) = true): MediaStorage {
  return {
    upload: vi.fn(typeof uploads === "function" ? uploads : async () => uploads),
    remove: vi.fn(async () => undefined),
  };
}

/** The photos and details step of a draft, with one picture already stored. */
function open(
  change: Partial<ProjectDbRow> = {},
  storage: MediaStorage = fakeStorage(),
  scope: "builder" | "admin" = "builder",
  step = "media",
) {
  renderWithMessages(
    <ProjectWizard
      scope={scope}
      project={stored({ images: [FRONT], ...change })}
      requestedStep={step}
      actions={actions}
      listHref="/projects"
      editBase="/projects"
      storage={storage}
      mediaBaseUrl="https://storage.example.test"
    />,
  );
  return storage;
}

const fileInput = (group: string) =>
  screen.getByRole("group", { name: group }).querySelector("input[type=file]") as HTMLInputElement;
const png = (name = "plan.png", dataBytes = 8) => pictureFile("image/png", dataBytes, name);
const press = async (name: string | RegExp) => {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name }));
  });
};
const sentWith = () => actions.saveStep.mock.calls[0]?.[0] as Record<string, unknown>;

beforeEach(() => {
  vi.clearAllMocks();
  window.history.replaceState(null, "", "/projects/x");
  actions.saveStep.mockResolvedValue(done);
});

describe("IT-project-wizard-media: the photos and details step (kept from the long form)", () => {
  it("asks a building for project images, floor plans, elevations and the brochure, never for plot images (ADR-239)", () => {
    open();
    for (const name of ["Project images", "Floor plans", "Elevations", "Brochure (PDF)"]) {
      expect(screen.getByRole("group", { name })).toBeInTheDocument();
    }
    expect(screen.queryByRole("group", { name: "Plot images" })).toBeNull();
    expect(screen.queryByRole("group", { name: form.media.groups.plotPhotos.label })).toBeNull();
  });

  it("asks a plot for its photos and the brochure only, and keeps them as the project's images (ADR-239)", async () => {
    const storage = open({ property_type: "plot" });
    expect(
      screen.getByRole("group", { name: form.media.groups.plotPhotos.label }),
    ).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Brochure (PDF)" })).toBeInTheDocument();
    for (const name of ["Project images", "Floor plans", "Elevations", "Plot images"]) {
      expect(screen.queryByRole("group", { name })).toBeNull();
    }
    expect(screen.getByText("front-view.jpg")).toBeVisible();
    fireEvent.change(fileInput(form.media.groups.plotPhotos.label), {
      target: { files: [png("plot-a.png")] },
    });
    await waitFor(() => expect(storage.upload).toHaveBeenCalledTimes(1));
    const [path] = (storage.upload as Mock).mock.calls[0] as [string, File];
    expect(path).toMatch(new RegExp(`^${PROJECT}/[0-9a-f]{8}-plot-a\\.png$`));
  });

  it("uploads a chosen file into the project's folder and sends its path when the step is saved", async () => {
    const storage = open();
    fireEvent.change(fileInput("Floor plans"), { target: { files: [png("Two BHK plan.png")] } });
    await waitFor(() => expect(storage.upload).toHaveBeenCalledTimes(1));
    const [path] = (storage.upload as Mock).mock.calls[0] as [string, File];
    expect(path).toMatch(new RegExp(`^${PROJECT}/[0-9a-f]{8}-Two-BHK-plan\\.png$`));
    expect(await screen.findByText("Two-BHK-plan.png")).toBeVisible();
    await press(words.buttons.continue);
    expect(sentWith()).toMatchObject({ step: "media", floorPlans: [path] });
  });

  it("refuses a file that is not a picture of a kind the site takes before sending it", async () => {
    const storage = open();
    const pdf = new File(["x"], "plan.pdf", { type: "application/pdf" });
    fireEvent.change(fileInput("Elevations"), { target: { files: [pdf] } });
    fireEvent.change(fileInput("Project images"), {
      target: { files: [new File(["<svg/>"], "plan.png", { type: "image/png" })] },
    });
    await waitFor(() => expect(screen.getAllByText(form.media.errors.type)).toHaveLength(2));
    expect(storage.upload).not.toHaveBeenCalled();
    await press(words.buttons.continue);
    expect(sentWith()).toMatchObject({ elevations: [], images: [FRONT] });
  });

  it("refuses a brochure over 10 MB", async () => {
    const storage = open();
    const brochure = new File(["x"], "brochure.pdf", { type: "application/pdf" });
    Object.defineProperty(brochure, "size", { value: 11 * 1024 * 1024 });
    fireEvent.change(fileInput("Brochure (PDF)"), { target: { files: [brochure] } });
    expect(await screen.findByText("Too large. The most is 10 MB.")).toBeVisible();
    expect(storage.upload).not.toHaveBeenCalled();
  });

  it("takes the hidden data out of a picture before it is sent", async () => {
    const storage = open();
    const clean = pictureFile("image/jpeg", 50, "front.jpg");
    const bytes = new Uint8Array(await clean.arrayBuffer());
    const secret = new TextEncoder().encode("GPS-SECRET");
    const comment = new Uint8Array([0xff, 0xfe, 0x00, secret.length + 2, ...secret]);
    const marked = new File([bytes.slice(0, 2), comment, bytes.slice(2)], "front.jpg", {
      type: "image/jpeg",
    });
    fireEvent.change(fileInput("Elevations"), { target: { files: [marked] } });
    await waitFor(() => expect(storage.upload).toHaveBeenCalledTimes(1));
    const [, sent] = (storage.upload as Mock).mock.calls[0] as [string, File];
    expect(sent.size).toBe(clean.size);
    expect(new TextDecoder().decode(await sent.arrayBuffer())).not.toContain("GPS-SECRET");
  });

  it("offers to lower the quality of a picture over 10 MB, and sends nothing yet", async () => {
    const storage = open();
    fireEvent.change(fileInput("Project images"), {
      target: { files: [png("huge.png", 11 * 1024 * 1024)] },
    });
    expect(await screen.findByText(en.imageReduce.offer.title)).toBeVisible();
    expect(storage.upload).not.toHaveBeenCalled();
  });

  it("lowers the quality when asked, and sends the lowered picture once it is used", async () => {
    const storage = open();
    fireEvent.change(fileInput("Project images"), {
      target: { files: [png("huge.png", 11 * 1024 * 1024)] },
    });
    await userEvent.click(await screen.findByRole("button", { name: en.imageReduce.reduce }));
    expect(await screen.findByText(en.imageReduce.ready.title)).toBeVisible();
    expect(storage.upload).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: en.imageReduce.use }));
    await waitFor(() => expect(storage.upload).toHaveBeenCalledTimes(1));
    const [path, sent] = (storage.upload as Mock).mock.calls[0] as [string, File];
    expect(path).toMatch(new RegExp(`^${PROJECT}/[0-9a-f]{8}-huge\\.webp$`));
    expect(sent.type).toBe("image/webp");
    await press(words.buttons.continue);
    expect(sentWith()).toMatchObject({ images: [FRONT, path] });
  });

  it("leaves a heavy picture out when another is chosen, and goes on with the rest", async () => {
    const storage = open();
    fireEvent.change(fileInput("Project images"), {
      target: { files: [png("huge.png", 11 * 1024 * 1024), png("small.png")] },
    });
    await userEvent.click(
      await screen.findByRole("button", { name: en.imageReduce.chooseAnother }),
    );
    await waitFor(() => expect(storage.upload).toHaveBeenCalledTimes(1));
    const [path] = (storage.upload as Mock).mock.calls[0] as [string, File];
    expect(path).toMatch(/small\.png$/);
    expect(screen.queryByText(en.imageReduce.offer.title)).toBeNull();
  });

  it("shows an upload that failed on its tile and does not send it", async () => {
    open({}, fakeStorage(false));
    fireEvent.change(fileInput("Floor plans"), { target: { files: [png()] } });
    expect(await screen.findByText(form.media.errors.upload)).toBeVisible();
    await press(words.buttons.continue);
    expect(sentWith()).toMatchObject({ floorPlans: [] });
  });

  it("does not save while a file is still on its way", async () => {
    open(
      {},
      fakeStorage(() => new Promise(() => undefined)),
    );
    fireEvent.change(fileInput("Floor plans"), { target: { files: [png()] } });
    expect(await screen.findByText(form.media.files.uploading)).toBeVisible();
    await press(words.buttons.continue);
    expect(actions.saveStep).not.toHaveBeenCalled();
    expect(notify.error).toHaveBeenCalledWith(form.media.wait);
  });

  it("takes a file added in this visit out of the bucket at once, and a saved one only after the save", async () => {
    const storage = open();
    fireEvent.change(fileInput("Floor plans"), { target: { files: [png("plan.png")] } });
    await screen.findByText("plan.png");
    const [path] = (storage.upload as Mock).mock.calls[0] as [string, File];
    await userEvent.click(screen.getByRole("button", { name: "Remove: plan.png" }));
    expect(storage.remove).toHaveBeenCalledWith([path]);

    (storage.remove as Mock).mockClear();
    await userEvent.click(screen.getByRole("button", { name: "Remove: front-view.jpg" }));
    expect(storage.remove).not.toHaveBeenCalled();
    await press(words.buttons.continue);
    await waitFor(() => expect(storage.remove).toHaveBeenCalledWith([FRONT]));
  });

  it("keeps a removed saved file in the bucket when the save fails", async () => {
    actions.saveStep.mockResolvedValue({ ok: false, code: "INTERNAL" });
    const storage = open();
    await userEvent.click(screen.getByRole("button", { name: "Remove: front-view.jpg" }));
    await press(words.buttons.continue);
    await waitFor(() => expect(notify.error).toHaveBeenCalled());
    expect(storage.remove).not.toHaveBeenCalled();
  });

  it("adds a video link and sends it", async () => {
    open();
    await userEvent.type(
      screen.getByRole("textbox", { name: form.media.videos.label }),
      "https://www.example.com/watch/tour{Enter}",
    );
    await press(words.buttons.continue);
    expect(sentWith()).toMatchObject({ videos: ["https://www.example.com/watch/tour"] });
  });
});

describe("IT-project-wizard-media: the admin's price trends (kept from the long form)", () => {
  it("holds the step back and marks the rows when a price trend is wrong", async () => {
    open({}, fakeStorage(), "admin", "admin");
    const trends = screen.getByRole("group", { name: form.trends.title });
    await userEvent.click(within(trends).getByRole("button", { name: form.trends.add }));
    fireEvent.change(within(trends).getByLabelText("₹ per sq.ft 1"), {
      target: { value: "eight" },
    });
    await changeField(within(trends).getByLabelText("Month 1"), "2026-10");
    await press(words.buttons.continue);
    expect(within(trends).getByText(form.trends.errors.priceNumber)).toBeVisible();
    expect(screen.getByText(form.trends.fix, { exact: false })).toBeTruthy();
    expect(screen.getByRole("heading", { name: words.admin.title })).toBeVisible();
  });
});
