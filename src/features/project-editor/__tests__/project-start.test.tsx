// @vitest-environment jsdom
import { act, fireEvent, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithMessages } from "../../../../tests/render-intl";
import en from "@/i18n/messages/en.json";
import { ProjectStart } from "../project-start.client";

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/lib/notify", () => ({ notify: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/features/analytics", () => ({ trackAnalyticsEvent: vi.fn() }));

const words = en.builderPortal.postProject;
const ai = words.ai;
const fill = vi.fn();
const fillPdf = vi.fn();
const noop = vi.fn();
const storage = { upload: vi.fn(), remove: vi.fn() };

function open(withPdf = false) {
  renderWithMessages(
    <ProjectStart
      wizard={{
        project: null,
        actions: { create: noop, saveStep: noop, submit: noop, update: noop },
        listHref: "/builder/projects",
        editBase: "/builder/projects",
        mediaBaseUrl: "https://storage.example.test",
      }}
      fill={fill}
      textMin={20}
      textMax={8000}
      perDay={10}
      {...(withPdf
        ? {
            fillPdf,
            uploadFolder: "00000000-0000-4000-a000-000000000009",
            pdfMaxBytes: 1024,
            pdfMaxPages: 30,
            uploadStorage: storage,
          }
        : {})}
    />,
  );
}

const choosePaste = () =>
  fireEvent.click(screen.getByRole("radio", { name: new RegExp(ai.start.paste.title) }));
const type = (text: string) =>
  fireEvent.change(screen.getByLabelText(ai.start.paste.label), { target: { value: text } });
const press = async (name: string) => {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name }));
  });
};

beforeEach(() => vi.clearAllMocks());

describe("IT-project-start: the AI start screen (builder posting plan PR 7)", () => {
  it("offers two ways, and Fill step by step opens the wizard with nothing filled or marked", async () => {
    open();
    expect(screen.getByRole("heading", { name: ai.start.title })).toBeVisible();
    await press(ai.start.continue);
    expect(screen.getByRole("heading", { name: words.type.title })).toBeVisible();
    expect(screen.queryByText(ai.check.title)).toBeNull();
    expect(fill).not.toHaveBeenCalled();
  });

  it("keeps the button off until the text is long enough", () => {
    open();
    choosePaste();
    expect(screen.getByRole("button", { name: ai.start.paste.button })).toBeDisabled();
    type("short");
    expect(screen.getByRole("button", { name: ai.start.paste.button })).toBeDisabled();
    type("Kadal Vista apartments in Chennai");
    expect(screen.getByRole("button", { name: ai.start.paste.button })).toBeEnabled();
  });

  it("opens the wizard with the filled boxes marked 'Check this'", async () => {
    fill.mockResolvedValue({
      ok: true,
      data: {
        status: "filled",
        values: { projectType: "residential", propertyType: "apartment" },
        marks: ["projectType", "propertyType"],
      },
    });
    open();
    choosePaste();
    type("Kadal Vista apartments in Chennai");
    await press(ai.start.paste.button);
    expect(fill).toHaveBeenCalledWith({ text: "Kadal Vista apartments in Chennai" });
    expect(screen.getByText(ai.check.title)).toBeVisible();
    expect(screen.getByRole("radio", { name: /Residential/ })).toBeChecked();
  });

  it("stays on the paste screen with the text kept when nothing was found, or the call failed", async () => {
    fill.mockResolvedValueOnce({ ok: true, data: { status: "nothing", values: {}, marks: [] } });
    open();
    choosePaste();
    type("Hello there, how are you today");
    await press(ai.start.paste.button);
    expect(screen.getByText(ai.start.none.title)).toBeVisible();
    fill.mockResolvedValueOnce({ ok: false, code: "UPSTREAM_FAILED" });
    await press(ai.start.paste.button);
    expect(screen.getByText(ai.start.failed.title)).toBeVisible();
    expect(screen.getByLabelText(ai.start.paste.label)).toHaveValue(
      "Hello there, how are you today",
    );
  });

  it("says calmly when the day's fill-ins are used up", async () => {
    fill.mockResolvedValue({ ok: false, code: "RATE_LIMITED", retryAfter: 3600 });
    open();
    choosePaste();
    type("Kadal Vista apartments in Chennai");
    await press(ai.start.paste.button);
    expect(screen.getByText(ai.start.limit.title)).toBeVisible();
  });
});

describe("IT-project-start-pdf: the brochure option (builder posting plan PR 8, ADR-258)", () => {
  const chooseUpload = () =>
    fireEvent.click(screen.getByRole("radio", { name: new RegExp(ai.start.upload.title) }));
  const pickFile = (file: File) =>
    fireEvent.change(document.querySelector('input[type="file"]') as HTMLInputElement, {
      target: { files: [file] },
    });
  const pdfFile = () => new File(["%PDF-1.4"], "kadal.pdf", { type: "application/pdf" });

  it("is not offered without the action and the folder (flag off, or nobody signed in)", () => {
    open(false);
    expect(screen.queryByRole("radio", { name: new RegExp(ai.start.upload.title) })).toBeNull();
  });

  it("says at once what is wrong with a file, and keeps the button off", () => {
    open(true);
    chooseUpload();
    expect(screen.getByRole("button", { name: ai.start.upload.button })).toBeDisabled();
    pickFile(new File(["x"], "photo.png", { type: "image/png" }));
    expect(screen.getByText(ai.start.upload.notPdf)).toBeVisible();
    pickFile(new File([new Uint8Array(2048)], "big.pdf", { type: "application/pdf" }));
    expect(screen.getByText(ai.start.upload.tooBig.replace("{size}", "0"))).toBeVisible();
    expect(screen.getByRole("button", { name: ai.start.upload.button })).toBeDisabled();
    expect(storage.upload).not.toHaveBeenCalled();
  });

  it("uploads to the person's own folder, asks the server, and opens the wizard with marks", async () => {
    storage.upload.mockResolvedValue(true);
    fillPdf.mockResolvedValue({
      ok: true,
      data: {
        status: "filled",
        values: { projectType: "residential", propertyType: "apartment" },
        marks: ["projectType", "propertyType"],
      },
    });
    open(true);
    chooseUpload();
    expect(screen.getByText(ai.start.upload.privacyTitle)).toBeVisible();
    pickFile(pdfFile());
    await press(ai.start.upload.button);
    const path = storage.upload.mock.calls[0]?.[0] as string;
    expect(path).toMatch(/^00000000-0000-4000-a000-000000000009\/[0-9a-f-]{36}\.pdf$/u);
    expect(fillPdf).toHaveBeenCalledWith({ path });
    expect(fill).not.toHaveBeenCalled();
    expect(screen.getByText(ai.check.title)).toBeVisible();
  });

  it("says so calmly when the upload fails, and asks the server nothing", async () => {
    storage.upload.mockResolvedValue(false);
    open(true);
    chooseUpload();
    pickFile(pdfFile());
    await press(ai.start.upload.button);
    expect(screen.getByText(ai.start.upload.uploadFailed)).toBeVisible();
    expect(fillPdf).not.toHaveBeenCalled();
  });

  it("takes the file away when the server could not start, and tells a too-long brochure apart", async () => {
    storage.upload.mockResolvedValue(true);
    fillPdf.mockResolvedValueOnce({ ok: false, code: "RATE_LIMITED", retryAfter: 3600 });
    open(true);
    chooseUpload();
    pickFile(pdfFile());
    await press(ai.start.upload.button);
    expect(screen.getByText(ai.start.limit.title)).toBeVisible();
    expect(storage.remove).toHaveBeenCalledTimes(1);
    fillPdf.mockResolvedValueOnce({
      ok: true,
      data: { status: "too_long", values: {}, marks: [] },
    });
    await press(ai.start.upload.button);
    expect(screen.getByText(ai.start.upload.tooLong.replace("{pages}", "30"))).toBeVisible();
    // The server already deleted the file in that case: nothing more to remove from here.
    expect(storage.remove).toHaveBeenCalledTimes(1);
  });
});
