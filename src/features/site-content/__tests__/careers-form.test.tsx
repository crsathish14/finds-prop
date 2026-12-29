// @vitest-environment jsdom
import { CAREERS_PAGE_LIMITS, CAREERS_PAGE_STARTING_WORDS } from "@/features/site";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { pictureFile } from "../../../../tests/image-files";
import { renderWithMessages } from "../../../../tests/render-intl";
import en from "@/i18n/messages/en.json";
import type { ActionResult } from "@/types/action";
import { careersFormOf, type CareersFormValues } from "../careers-form";
import type { CareersStorage } from "../careers-storage";

const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/lib/notify", () => ({ notify: toast }));
// A stand-in for the browser's own decoding and encoding: a picture "weighs" 100,000 bytes times the quality.
vi.mock("@/lib/image-browser", () => ({
  browserImageDeps: {
    decode: async () => ({ width: 100, height: 100, close: () => undefined }),
    encode: async (_picture: unknown, _size: unknown, type: string, quality: number) =>
      new Blob([new Uint8Array(Math.round(quality * 600_000))], { type }),
  },
}));

const { CareersForm } = await import("../careers-form.client");

const words = en.admin.siteContent.careers;
const frame = en.admin.siteContent;
const ok: ActionResult<unknown> = { ok: true, data: { key: "careers_page" } };
const STORED =
  "http://127.0.0.1:54321/storage/v1/object/public/site-assets/careers/stored-one.webp";

const START = careersFormOf(undefined, CAREERS_PAGE_STARTING_WORDS);

function fakeStorage(kept = true): CareersStorage & { uploaded: string[]; removed: string[] } {
  const uploaded: string[] = [];
  const removed: string[] = [];
  return {
    uploaded,
    removed,
    upload: vi.fn(async (path: string) => {
      uploaded.push(path);
      return kept;
    }),
    remove: vi.fn(async (paths: readonly string[]) => {
      removed.push(...paths);
    }),
  };
}

function open(
  options: {
    initial?: CareersFormValues;
    saved?: boolean;
    save?: (input: Record<string, unknown>) => Promise<ActionResult<unknown>>;
    storage?: CareersStorage;
  } = {},
) {
  const save = options.save ?? vi.fn(async () => ok);
  renderWithMessages(
    <CareersForm
      initial={options.initial ?? START.values}
      saved={options.saved ?? false}
      limits={CAREERS_PAGE_LIMITS}
      save={save}
      storage={options.storage ?? fakeStorage()}
      backHref="/admin/careers"
    />,
  );
  return save;
}

const chooseFile = (file: File) => {
  const input = document.querySelector<HTMLInputElement>('input[type="file"]');
  if (!input) throw new Error("no file input");
  fireEvent.change(input, { target: { files: [file] } });
};

const saveButton = () => screen.getByRole("button", { name: frame.save.save });
const lastPayload = (save: ReturnType<typeof open>) =>
  vi.mocked(save).mock.calls.at(-1)?.[0] as Record<string, never>;

const savedWithPicture: CareersFormValues = {
  ...START.values,
  imageUrl: STORED,
  imageAlt: "The team at work",
};

beforeEach(() => vi.clearAllMocks());

describe("CareersForm: the admin's Careers page content (WEB-BL-022)", () => {
  it("opens with the starting words, says nothing is saved yet, and has a way back", () => {
    open();
    expect(screen.getByRole("heading", { level: 1, name: words.title })).toBeVisible();
    expect(screen.getByLabelText(new RegExp(`^${words.banner.headline}`))).toHaveValue(
      "Help people find the right home.",
    );
    expect(screen.getByText(words.notSaved.title)).toBeVisible();
    expect(screen.getByRole("link", { name: words.back })).toHaveAttribute(
      "href",
      "/admin/careers",
    );
    expect(screen.queryByRole("navigation", { name: en.admin.nav.siteContent })).toBeNull();
  });

  it("does not say nothing is saved once something is", () => {
    open({ saved: true });
    expect(screen.queryByText(words.notSaved.title)).toBeNull();
  });

  it("has a box for every part of the page", () => {
    open();
    for (const label of [
      words.banner.eyebrow,
      words.banner.headline,
      words.banner.emphasis,
      words.banner.text,
      words.banner.buttonLabel,
      words.picture.altLabel,
      words.search.metaTitle,
      words.search.metaDescription,
    ]) {
      expect(screen.getByLabelText(new RegExp(`^${label}`))).toBeVisible();
    }
    for (const title of [
      words.banner.title,
      words.howWeWork.title,
      words.openJobs.title,
      words.howToApply.title,
      words.search.title,
    ]) {
      expect(screen.getByRole("heading", { name: title })).toBeVisible();
    }
    expect(screen.getByRole("switch", { name: new RegExp(words.howWeWork.show) })).toBeChecked();
  });

  it("limits each box to what the public page reads", () => {
    open();
    expect(screen.getByLabelText(new RegExp(`^${words.banner.buttonLabel}`))).toHaveAttribute(
      "maxlength",
      "24",
    );
    expect(screen.getByLabelText(new RegExp(`^${words.banner.headline}`))).toHaveAttribute(
      "maxlength",
      String(CAREERS_PAGE_LIMITS.headline),
    );
  });

  it("sends every box as typed, without the row ids", async () => {
    const save = open();
    const user = userEvent.setup();
    const headline = screen.getByLabelText(new RegExp(`^${words.banner.headline}`));
    await user.clear(headline);
    await user.type(headline, "Come and build with us.");
    await user.click(saveButton());
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    const payload = lastPayload(save) as Record<string, unknown>;
    expect(payload.headline).toBe("Come and build with us.");
    expect(payload.buttonLabel).toBe("See open jobs");
    expect(payload.imageUrl).toBe("");
    expect(payload.howWeWork).toMatchObject({ show: true, heading: "How we work" });
    expect(
      (payload.howWeWork as { points: object[] }).points.every((point) => !("id" in point)),
    ).toBe(true);
    expect(toast.success).toHaveBeenCalledWith(words.saved.title, expect.anything());
    expect(router.refresh).toHaveBeenCalled();
  });

  it("saves a section as hidden and an emptied box as empty", async () => {
    const save = open();
    const user = userEvent.setup();
    await user.click(screen.getByRole("switch", { name: new RegExp(words.howToApply.show) }));
    await user.clear(screen.getByLabelText(new RegExp(`^${words.banner.eyebrow}`)));
    await user.click(saveButton());
    await waitFor(() => expect(save).toHaveBeenCalled());
    const payload = lastPayload(save) as Record<string, unknown>;
    expect(payload.eyebrow).toBe("");
    expect(payload.howToApply).toMatchObject({ show: false });
  });

  it("says on the box when the words to colour are not in the headline, without stopping the save", async () => {
    const save = open();
    const user = userEvent.setup();
    const emphasis = screen.getByLabelText(new RegExp(`^${words.banner.emphasis}`));
    await user.type(emphasis, "dream");
    expect(screen.getByText(words.banner.emphasisMissing)).toBeVisible();
    await user.clear(emphasis);
    await user.type(emphasis, "right home");
    expect(screen.queryByText(words.banner.emphasisMissing)).toBeNull();
    await user.type(emphasis, "s");
    expect(screen.getByText(words.banner.emphasisMissing)).toBeVisible();
    await user.click(saveButton());
    await waitFor(() => expect(save).toHaveBeenCalled());
  });

  it("puts the server's problems on their boxes and counts them at the top", async () => {
    const save = vi.fn(async () => ({
      ok: false as const,
      code: "VALIDATION" as const,
      fieldErrors: {
        headline: [{ key: "validation.required" }],
        "howWeWork.points.1.title": [{ key: "validation.tooLong", params: { maximum: 80 } }],
      },
    }));
    open({ save });
    await userEvent.setup().click(saveButton());
    expect(await screen.findByText(/2 things need attention/)).toBeVisible();
    const headline = screen.getByLabelText(new RegExp(`^${words.banner.headline}`));
    expect(headline).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText(`${words.point.titleLabel} 2`)).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("puts the boxes back to what was loaded when Discard is pressed", async () => {
    open();
    const user = userEvent.setup();
    const headline = screen.getByLabelText(new RegExp(`^${words.banner.headline}`));
    await user.type(headline, " extra");
    await user.click(screen.getByRole("button", { name: frame.save.cancel }));
    expect(headline).toHaveValue("Help people find the right home.");
  });

  describe("the preview", () => {
    const preview = () => screen.getByRole("region", { name: frame.previewLabel });

    it("follows what is typed and leaves out an empty box and a hidden section", async () => {
      open();
      const user = userEvent.setup();
      expect(preview()).toHaveTextContent("Help people find the right home.");
      expect(preview()).toHaveTextContent("Start with the buyer");
      await user.clear(screen.getByLabelText(new RegExp(`^${words.banner.buttonLabel}`)));
      expect(preview()).not.toHaveTextContent("See open jobs");
      await user.click(screen.getByRole("switch", { name: new RegExp(words.howWeWork.show) }));
      expect(preview()).not.toHaveTextContent("Start with the buyer");
      await user.clear(screen.getByLabelText(new RegExp(`^${words.banner.headline}`)));
      expect(preview()).toHaveTextContent(words.preview.noHeadline);
    });
  });

  describe("the points and steps", () => {
    const rows = (name: string) =>
      screen
        .getAllByRole("group", { name: new RegExp(`^${name} \\d+$`) })
        .map((row) => within(row).getAllByRole("textbox")[0] as HTMLInputElement);

    it("lists them in order and moves one down with its button", async () => {
      open();
      const user = userEvent.setup();
      expect(rows(words.point.row).map((box) => box.value)).toEqual([
        "Start with the buyer",
        "Meet people in person",
        "Learn new tools",
        "Own your results",
      ]);
      await user.click(
        screen.getByRole("button", { name: `${words.list.moveDown}: Start with the buyer` }),
      );
      expect(
        rows(words.point.row)
          .map((box) => box.value)
          .slice(0, 2),
      ).toEqual(["Meet people in person", "Start with the buyer"]);
      await user.click(
        screen.getByRole("button", { name: `${words.list.moveUp}: Own your results` }),
      );
      expect(rows(words.point.row).map((box) => box.value)).toEqual([
        "Meet people in person",
        "Start with the buyer",
        "Own your results",
        "Learn new tools",
      ]);
    });

    it("sends the new order", async () => {
      const save = open();
      const user = userEvent.setup();
      await user.click(
        screen.getByRole("button", { name: `${words.list.moveDown}: Choose a job` }),
      );
      await user.click(saveButton());
      await waitFor(() => expect(save).toHaveBeenCalled());
      const steps = (lastPayload(save).howToApply as unknown as { steps: { title: string }[] })
        .steps;
      expect(steps.map((step) => step.title)).toEqual([
        "Send your resume",
        "Choose a job",
        "We get in touch",
      ]);
    });

    it("removes one", async () => {
      const save = open();
      const user = userEvent.setup();
      await user.click(
        screen.getByRole("button", { name: `${words.list.remove}: Learn new tools` }),
      );
      expect(rows(words.point.row)).toHaveLength(3);
      await user.click(saveButton());
      await waitFor(() => expect(save).toHaveBeenCalled());
      const points = (lastPayload(save).howWeWork as unknown as { points: { title: string }[] })
        .points;
      expect(points.map((point) => point.title)).not.toContain("Learn new tools");
    });

    it("adds up to 6 points and then turns Add off and says the list is full", async () => {
      open();
      const user = userEvent.setup();
      const add = () => screen.getByRole("button", { name: words.point.add });
      await user.click(add());
      await user.click(add());
      expect(rows(words.point.row)).toHaveLength(6);
      expect(add()).toBeDisabled();
      expect(screen.getAllByText(words.list.full).length).toBeGreaterThan(0);
      expect(screen.getByText("6 / 6")).toBeVisible();
    });

    it("adds up to 5 steps", async () => {
      open();
      const user = userEvent.setup();
      const add = () => screen.getByRole("button", { name: words.step.add });
      await user.click(add());
      await user.click(add());
      expect(rows(words.step.row)).toHaveLength(5);
      expect(add()).toBeDisabled();
    });

    it("shows a line when a list is empty", async () => {
      open({ initial: { ...START.values, steps: [] } });
      expect(screen.getByText(words.step.empty)).toBeVisible();
    });
  });

  describe("the picture", () => {
    it("says the teal panel is shown when there is no picture, and offers Choose a picture", () => {
      open();
      expect(screen.getByText(words.picture.none)).toBeVisible();
      expect(screen.getByRole("button", { name: words.picture.choose })).toBeVisible();
      expect(screen.queryByRole("button", { name: words.picture.remove })).toBeNull();
    });

    it("uploads a chosen picture to the Careers folder, shows it and saves its address with its description", async () => {
      const storage = fakeStorage();
      const save = open({ storage });
      const user = userEvent.setup();
      chooseFile(pictureFile("image/webp", 2000));
      await waitFor(() => expect(storage.uploaded).toHaveLength(1));
      expect(storage.uploaded[0]).toMatch(/^careers\/[0-9a-f-]+\.webp$/);
      expect(storage.uploaded[0]?.startsWith("blog/")).toBe(false);
      expect(await screen.findByRole("button", { name: words.picture.replace })).toBeVisible();
      await user.type(screen.getByLabelText(new RegExp(`^${words.picture.altLabel}`)), "The team");
      await user.click(saveButton());
      await waitFor(() => expect(save).toHaveBeenCalled());
      const payload = lastPayload(save) as Record<string, unknown>;
      expect(payload.imageUrl).toBe(
        `http://127.0.0.1:54321/storage/v1/object/public/site-assets/${storage.uploaded[0]}`,
      );
      expect(payload.imageAlt).toBe("The team");
      expect(storage.removed).toEqual([]);
    });

    it("takes away a picture of this visit that is replaced", async () => {
      const storage = fakeStorage();
      open({ storage });
      chooseFile(pictureFile("image/webp", 2000));
      await waitFor(() => expect(storage.uploaded).toHaveLength(1));
      await screen.findByRole("button", { name: words.picture.replace });
      chooseFile(pictureFile("image/png", 2000));
      await waitFor(() => expect(storage.uploaded).toHaveLength(2));
      await waitFor(() => expect(storage.removed).toEqual([storage.uploaded[0]]));
    });

    it("takes away a picture of this visit that is removed, and clears its description", async () => {
      const storage = fakeStorage();
      open({ storage });
      chooseFile(pictureFile("image/webp", 2000));
      await waitFor(() => expect(storage.uploaded).toHaveLength(1));
      const user = userEvent.setup();
      await user.type(screen.getByLabelText(new RegExp(`^${words.picture.altLabel}`)), "The team");
      await user.click(await screen.findByRole("button", { name: words.picture.remove }));
      expect(storage.removed).toEqual([storage.uploaded[0]]);
      expect(screen.getByText(words.picture.none)).toBeVisible();
      expect(screen.getByLabelText(new RegExp(`^${words.picture.altLabel}`))).toHaveValue("");
    });

    it("takes away a picture of this visit on Discard", async () => {
      const storage = fakeStorage();
      open({ storage });
      chooseFile(pictureFile("image/webp", 2000));
      await waitFor(() => expect(storage.uploaded).toHaveLength(1));
      await userEvent.setup().click(screen.getByRole("button", { name: frame.save.cancel }));
      expect(storage.removed).toEqual([storage.uploaded[0]]);
      expect(screen.getByText(words.picture.none)).toBeVisible();
    });

    it("never takes away the saved picture when it is replaced, until the save has worked", async () => {
      const storage = fakeStorage();
      const save = open({ initial: savedWithPicture, saved: true, storage });
      chooseFile(pictureFile("image/webp", 2000));
      await waitFor(() => expect(storage.uploaded).toHaveLength(1));
      expect(storage.removed).toEqual([]);
      await userEvent.setup().click(saveButton());
      await waitFor(() => expect(save).toHaveBeenCalled());
      await waitFor(() => expect(storage.removed).toEqual(["careers/stored-one.webp"]));
    });

    it("keeps the saved picture's file when the save fails", async () => {
      const storage = fakeStorage();
      const save = vi.fn(async () => ({
        ok: false as const,
        code: "VALIDATION" as const,
        fieldErrors: { imageAlt: [{ key: "validation.required" }] },
      }));
      open({ initial: savedWithPicture, saved: true, storage, save });
      chooseFile(pictureFile("image/webp", 2000));
      await waitFor(() => expect(storage.uploaded).toHaveLength(1));
      await userEvent.setup().click(saveButton());
      await waitFor(() => expect(save).toHaveBeenCalled());
      expect(storage.removed).toEqual([]);
    });

    it("takes away the saved picture's file once its removal is saved", async () => {
      const storage = fakeStorage();
      const save = open({ initial: savedWithPicture, saved: true, storage });
      const user = userEvent.setup();
      await user.click(screen.getByRole("button", { name: words.picture.remove }));
      expect(storage.removed).toEqual([]);
      await user.click(saveButton());
      await waitFor(() => expect(save).toHaveBeenCalled());
      expect(lastPayload(save).imageUrl).toBe("");
      await waitFor(() => expect(storage.removed).toEqual(["careers/stored-one.webp"]));
    });

    it("puts the server's refusal of the description under the description", async () => {
      const save = vi.fn(async () => ({
        ok: false as const,
        code: "VALIDATION" as const,
        fieldErrors: { imageAlt: [{ key: "validation.required" }] },
      }));
      open({ initial: savedWithPicture, saved: true, save });
      await userEvent.setup().click(saveButton());
      expect(await screen.findByText(en.validation.required)).toBeVisible();
      expect(screen.getByLabelText(new RegExp(`^${words.picture.altLabel}`))).toHaveAttribute(
        "aria-invalid",
        "true",
      );
    });

    it("refuses a kind of picture the bucket does not take, and uploads nothing", async () => {
      const storage = fakeStorage();
      open({ storage });
      chooseFile(new File(["<svg/>"], "team.svg", { type: "image/svg+xml" }));
      expect(await screen.findByRole("alert")).toHaveTextContent(words.picture.wrongType);
      expect(storage.uploaded).toEqual([]);
    });

    it("says so when the upload fails, and does not set a picture", async () => {
      const storage = fakeStorage(false);
      open({ storage });
      chooseFile(pictureFile("image/webp", 2000));
      expect(await screen.findByRole("alert")).toHaveTextContent(words.picture.failed);
      expect(screen.getByText(words.picture.none)).toBeVisible();
    });

    it("offers to lower the quality of a picture over 480 KB, uploads nothing yet, and uploads the lowered one when used", async () => {
      const storage = fakeStorage();
      open({ storage });
      chooseFile(pictureFile("image/png", 2 * 1048576));
      expect(await screen.findByText(en.imageReduce.offer.title)).toBeVisible();
      expect(storage.uploaded).toEqual([]);
      fireEvent.click(await screen.findByRole("button", { name: en.imageReduce.reduce }));
      expect(await screen.findByText(en.imageReduce.ready.title)).toBeVisible();
      fireEvent.click(screen.getByRole("button", { name: en.imageReduce.use }));
      await waitFor(() => expect(storage.uploaded).toHaveLength(1));
      expect(storage.uploaded[0]).toMatch(/^careers\/.+\.webp$/);
    });
  });
});
