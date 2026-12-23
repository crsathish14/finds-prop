/* eslint-disable id-length, id-denylist -- pdf-lib places text at `x` and `y`, and pdf.js names the words of a piece of text `str` */
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { describe, expect, it, vi } from "vitest";
import { FILL_PDF_MAX_BYTES, FILL_PDF_TEXT_MAX } from "../ai-fill-pdf";
import { createBrochureEngine, joinTextItems } from "../brochure-engine";
import {
  prepareBrochure,
  SHRINK_SETTINGS,
  type BrochureEngine,
  type OpenedPdf,
  type RenderedPage,
  type ShrinkSetting,
} from "../brochure-shrink";

/** The smallest JPEG there is (1 by 1 pixel): enough for the writer to embed. All made up, nothing from a real brochure. */
const TINY_JPEG = Uint8Array.from(
  Buffer.from(
    "/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=",
    "base64",
  ),
);

const FIRST_SETTING = SHRINK_SETTINGS[0] as ShrinkSetting;
const SECOND_SETTING = SHRINK_SETTINGS[1] as ShrinkSetting;

const pdfFile = (size = 100, name = "brochure.pdf") => {
  const bytes = new Uint8Array(size);
  bytes.set(new TextEncoder().encode("%PDF-1.4"));
  return new File([bytes], name, { type: "application/pdf" });
};

/** A fake engine: `pages` pages with the given words, and a copy of `copySizes[n]` bytes for the n-th try. */
function fakeEngine(input: {
  pages?: number;
  words?: (index: number) => string | Error;
  copySizes?: number[];
  openFails?: boolean;
  renderFails?: boolean;
  closeFails?: boolean;
}) {
  const pages = input.pages ?? 3;
  const renders: Array<{ index: number; width: number; quality: number }> = [];
  const built: number[] = [];
  const close = vi.fn(async () => {
    if (input.closeFails) throw new Error("close failed");
  });
  const opened: OpenedPdf = {
    pageCount: pages,
    pageText: vi.fn(async (index: number) => {
      const words = input.words?.(index) ?? `page ${index + 1} Rs 85 lakh, possession March 2027`;
      if (words instanceof Error) throw words;
      return words;
    }),
    renderPage: vi.fn(async (index, setting): Promise<RenderedPage> => {
      if (input.renderFails) throw new Error("out of memory");
      renders.push({ index, width: setting.width, quality: setting.quality });
      return { jpeg: TINY_JPEG, widthPoints: 600, heightPoints: 800 };
    }),
    close,
  };
  const engine: BrochureEngine = {
    open: vi.fn(async () => {
      if (input.openFails) throw new Error("password required");
      return opened;
    }),
    build: vi.fn(async () => {
      const size = (input.copySizes ?? [1000])[built.length] ?? 1000;
      built.push(size);
      return new Uint8Array(size);
    }),
  };
  return { engine, opened, renders, built, close };
}

describe("UT-brochure-shrink-prepare: the decisions (ADR-258, shrinking in the browser)", () => {
  it("keeps a brochure that already fits, reads its words, draws nothing, and frees the library", async () => {
    const { engine, renders, close } = fakeEngine({});
    const file = pdfFile(5000);
    const result = await prepareBrochure(file, { engine, maxBytes: 10_000 });
    expect(result).toMatchObject({ ok: true, shrunk: false });
    if (!result.ok) return;
    expect(result.file).toBe(file);
    expect(result.text).toContain("Rs 85 lakh");
    expect(result.text).toContain("page 3");
    expect(renders).toEqual([]);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it("makes a small copy of a brochure over the limit: every page drawn, only the copy is handed back", async () => {
    const { engine, renders, built, close } = fakeEngine({ copySizes: [4000] });
    const file = pdfFile(50_000);
    const progress: Array<[number, number]> = [];
    const result = await prepareBrochure(file, {
      engine,
      maxBytes: 10_000,
      onProgress: (page, pages) => progress.push([page, pages]),
    });
    expect(result.ok && result.shrunk).toBe(true);
    if (!result.ok) return;
    expect(result.file).not.toBe(file);
    expect(result.file.size).toBe(4000);
    expect(result.file.type).toBe("application/pdf");
    expect(renders.map((render) => render.index)).toEqual([0, 1, 2]);
    expect(renders[0]).toMatchObject(FIRST_SETTING);
    expect(built).toHaveLength(1);
    expect(progress).toEqual([
      [1, 3],
      [2, 3],
      [3, 3],
    ]);
    expect(result.text).toContain("Rs 85 lakh");
    expect(close).toHaveBeenCalledTimes(1);
  });

  it("tries smaller pictures when the first copy is still too big, then gives up plainly", async () => {
    const second = fakeEngine({ copySizes: [20_000, 4000] });
    const ok = await prepareBrochure(pdfFile(50_000), { engine: second.engine, maxBytes: 10_000 });
    expect(ok.ok).toBe(true);
    expect(
      second.renders.filter((render) => render.index === 0).map((render) => render.width),
    ).toEqual([FIRST_SETTING.width, SECOND_SETTING.width]);

    const never = fakeEngine({ copySizes: [20_000, 20_000, 20_000] });
    const result = await prepareBrochure(pdfFile(50_000), {
      engine: never.engine,
      maxBytes: 10_000,
    });
    expect(result).toEqual({ ok: false, failure: "cannot_shrink" });
    expect(never.built).toHaveLength(SHRINK_SETTINGS.length);
    expect(never.close).toHaveBeenCalledTimes(1);
  });

  it("refuses a brochure over the page limit before drawing or reading anything", async () => {
    const { engine, opened, renders, close } = fakeEngine({ pages: 31 });
    const result = await prepareBrochure(pdfFile(50_000), {
      engine,
      maxBytes: 10_000,
      maxPages: 30,
    });
    expect(result).toEqual({ ok: false, failure: "too_long" });
    expect(opened.pageText).not.toHaveBeenCalled();
    expect(renders).toEqual([]);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it("refuses a file over the largest the browser takes in, without opening it", async () => {
    const { engine } = fakeEngine({});
    const result = await prepareBrochure(pdfFile(2000), { engine, sourceMaxBytes: 1000 });
    expect(result).toEqual({ ok: false, failure: "too_big" });
    expect(engine.open).not.toHaveBeenCalled();
  });

  it("refuses a file that is not a PDF", async () => {
    const { engine } = fakeEngine({});
    const result = await prepareBrochure(new File(["GIF89a"], "x.pdf"), { engine });
    expect(result).toEqual({ ok: false, failure: "not_pdf" });
    expect(engine.open).not.toHaveBeenCalled();
  });

  it("says it cannot read a locked or broken file, one with no pages, and a file the browser cannot hold", async () => {
    const locked = fakeEngine({ openFails: true });
    expect(await prepareBrochure(pdfFile(), { engine: locked.engine })).toEqual({
      ok: false,
      failure: "cannot_read",
    });
    const empty = fakeEngine({ pages: 0 });
    expect(await prepareBrochure(pdfFile(), { engine: empty.engine })).toEqual({
      ok: false,
      failure: "cannot_read",
    });
    expect(empty.close).toHaveBeenCalledTimes(1);
    const heavy = pdfFile();
    vi.spyOn(heavy, "arrayBuffer").mockRejectedValue(new Error("out of memory"));
    expect(await prepareBrochure(heavy, { engine: fakeEngine({}).engine })).toEqual({
      ok: false,
      failure: "cannot_read",
    });
  });

  it("says it cannot read the brochure when a page cannot be drawn, and still frees the library", async () => {
    const { engine, close } = fakeEngine({ renderFails: true });
    const result = await prepareBrochure(pdfFile(50_000), { engine, maxBytes: 10_000 });
    expect(result).toEqual({ ok: false, failure: "cannot_read" });
    expect(close).toHaveBeenCalledTimes(1);
  });

  it("is not stopped by a library that will not close", async () => {
    const { engine } = fakeEngine({ closeFails: true });
    const result = await prepareBrochure(pdfFile(500), { engine, maxBytes: 10_000 });
    expect(result.ok).toBe(true);
  });

  it("gives no words for a scanned brochure, skips a page it cannot read, and limits the words", async () => {
    const scan = fakeEngine({ words: () => " \n" });
    const scanned = await prepareBrochure(pdfFile(500), { engine: scan.engine, maxBytes: 10_000 });
    expect(scanned.ok && scanned.text).toBeNull();

    const partly = fakeEngine({
      words: (index) =>
        index === 1 ? new Error("bad page") : `Starting at Rs 85 lakh, page ${index}`,
    });
    const some = await prepareBrochure(pdfFile(500), { engine: partly.engine, maxBytes: 10_000 });
    expect(some.ok && some.text).toContain("Rs 85 lakh");

    const long = fakeEngine({ pages: 30, words: () => "word ".repeat(2000) });
    const capped = await prepareBrochure(pdfFile(500), { engine: long.engine, maxBytes: 10_000 });
    expect(capped.ok && capped.text?.length).toBeLessThanOrEqual(FILL_PDF_TEXT_MAX);
    // It stops reading pages once it has enough words.
    expect(vi.mocked(long.opened.pageText).mock.calls.length).toBeLessThan(30);
  });
});

describe("IT-brochure-engine: the real libraries on made-up files", () => {
  const require = createRequire(import.meta.url);
  const workerSrc = pathToFileURL(
    require.resolve("pdfjs-dist/legacy/build/pdf.worker.min.mjs"),
  ).toString();
  const engine = createBrochureEngine({ workerSrc });

  async function madeUpBrochure(): Promise<Uint8Array> {
    const document = await PDFDocument.create();
    const font = await document.embedFont(StandardFonts.Helvetica);
    const first = document.addPage([400, 600]);
    first.drawText("Kadal Vista, Perungudi", { x: 30, y: 500, size: 18, font });
    first.drawText("Starting at Rs 85 lakh", { x: 30, y: 450, size: 14, font });
    const second = document.addPage([400, 600]);
    second.drawText("Possession March 2027", { x: 30, y: 500, size: 14, font });
    return document.save();
  }

  it("reads the page count and the words of a PDF's text layer, and takes it over the limit as it is", async () => {
    const bytes = await madeUpBrochure();
    const file = new File([bytes.slice()], "kadal.pdf", { type: "application/pdf" });
    const result = await prepareBrochure(file, { engine });
    expect(result.ok && result.shrunk).toBe(false);
    if (!result.ok) return;
    expect(result.text).toContain("Starting at Rs 85 lakh");
    expect(result.text).toContain("Possession March 2027");
    expect(result.file).toBe(file);
  });

  it("opens a PDF and counts its pages", async () => {
    const opened = await engine.open(await madeUpBrochure());
    try {
      expect(opened.pageCount).toBe(2);
      expect(await opened.pageText(0)).toContain("Kadal Vista");
    } finally {
      await opened.close();
    }
  });

  it("cannot open a broken file", async () => {
    const broken = new File([new TextEncoder().encode("%PDF-1.4\nnot really a pdf")], "x.pdf");
    expect(await prepareBrochure(broken, { engine })).toEqual({
      ok: false,
      failure: "cannot_read",
    });
  });

  it("writes one page per picture, with the original page shape, under the upload limit", async () => {
    const pages: RenderedPage[] = [
      { jpeg: TINY_JPEG, widthPoints: 400, heightPoints: 600 },
      { jpeg: TINY_JPEG, widthPoints: 842, heightPoints: 595 },
    ];
    const copy = await engine.build(pages);
    expect(copy.byteLength).toBeLessThan(FILL_PDF_MAX_BYTES);
    const reread = await PDFDocument.load(copy);
    expect(reread.getPageCount()).toBe(2);
    expect(reread.getPage(0).getSize()).toEqual({ width: 400, height: 600 });
    expect(reread.getPage(1).getSize()).toEqual({ width: 842, height: 595 });
    // The copy has pictures and no words: that is why the words are read from the original first.
    const opened = await engine.open(copy);
    try {
      expect((await opened.pageText(0)).trim()).toBe("");
    } finally {
      await opened.close();
    }
  });
});

describe("UT-brochure-engine-text: the words of a page", () => {
  it("joins the pieces, a line break where the page has one, and skips marks that are not words", () => {
    expect(
      joinTextItems([
        { str: "Starting at ", hasEOL: false },
        { str: "Rs 85 lakh", hasEOL: true },
        { type: "beginMarkedContent" },
        { str: "Possession March 2027", hasEOL: false },
      ]),
    ).toBe("Starting at Rs 85 lakh\nPossession March 2027");
  });
});
