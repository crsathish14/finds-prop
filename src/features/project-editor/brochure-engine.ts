import type { BrochureEngine, OpenedPdf, RenderedPage, ShrinkSetting } from "./brochure-shrink";

/**
 * The two libraries behind the brochure shrinking (ADR-258): `pdfjs-dist` reads the PDF and draws its pages, `pdf-lib`
 * writes the small copy. This file is only ever loaded by `brochure-shrink.ts`, after a brochure has been chosen, with a
 * dynamic `import()`, so neither library is part of the main bundle.
 *
 * Browser details that matter here:
 * - The legacy build of pdf.js is used: it runs on older phones (the plain build needs recent browser features).
 * - The worker is a file of our own site (a static asset the bundler writes), so the content security policy needs no
 *   change: with no `worker-src` the policy falls back to `script-src 'self'`. A `blob:` worker would not be allowed,
 *   and pdf.js makes one only for a worker on another site, which this is not.
 * - WebAssembly is switched off (`useWasm: false`): the policy has no `'wasm-unsafe-eval'`, and it is not weakened for
 *   this. pdf.js then uses its plain JavaScript decoders.
 * - Pages are drawn one at a time on one canvas that is emptied after each page, so a phone holds one page at a time.
 */

/** The tallest picture of a page, in pixels, so a very long page does not make a canvas a phone cannot hold. */
const MAX_PAGE_HEIGHT = 2200;
/** The white a page is drawn on: a picture with no background would turn black when saved as a JPEG. */
const PAGE_BACKGROUND = "white";

/** A canvas and the way to read it back as a JPEG, so a test (and Node) can bring their own. */
export interface CanvasHandle {
  readonly canvas: HTMLCanvasElement;
  jpeg(quality: number): Promise<Uint8Array>;
  release(): void;
}
export type MakeCanvas = (width: number, height: number) => CanvasHandle;

const browserCanvas: MakeCanvas = (width, height) => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return {
    canvas,
    jpeg: (quality) =>
      new Promise<Uint8Array>((resolve, reject) => {
        canvas.toBlob(
          (blob) => {
            if (blob === null) reject(new Error("The picture could not be made"));
            else void blob.arrayBuffer().then((buffer) => resolve(new Uint8Array(buffer)), reject);
          },
          "image/jpeg",
          quality,
        );
      }),
    release: () => {
      // A canvas of size 0 gives its memory back at once, before the garbage collector comes.
      canvas.width = 0;
      canvas.height = 0;
    },
  };
};

async function loadPdfjs(workerSrc: string | undefined) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc =
    workerSrc ?? new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url).toString();
  return pdfjs;
}

/* eslint-disable id-denylist -- pdf.js names the words of a piece of text `str` */
/** The words of one page as a string, a line break where the page has one. */
export function joinTextItems(
  items: readonly ({ str: string; hasEOL: boolean } | { type: string })[],
): string {
  let words = "";
  for (const item of items) {
    if ("str" in item) words += item.hasEOL ? `${item.str}\n` : item.str;
  }
  return words;
}
/* eslint-enable id-denylist */

export interface EngineOptions {
  /** Only for a test or Node: where pdf.js finds its worker file. In the browser the bundler's own asset is used. */
  readonly workerSrc?: string;
  readonly makeCanvas?: MakeCanvas;
}

export function createBrochureEngine(options: EngineOptions = {}): BrochureEngine {
  const makeCanvas = options.makeCanvas ?? browserCanvas;
  return {
    async open(bytes: Uint8Array): Promise<OpenedPdf> {
      const pdfjs = await loadPdfjs(options.workerSrc);
      // A copy: pdf.js hands the buffer to its worker, which would empty the caller's array.
      const task = pdfjs.getDocument({ data: bytes.slice(), useWasm: false });
      let document;
      try {
        document = await task.promise;
      } catch (error) {
        await task.destroy().catch(() => undefined);
        throw error;
      }
      const pdf = document;
      return {
        pageCount: pdf.numPages,
        async pageText(index: number): Promise<string> {
          const page = await pdf.getPage(index + 1);
          try {
            const content = await page.getTextContent();
            return joinTextItems(content.items);
          } finally {
            page.cleanup();
          }
        },
        async renderPage(index: number, setting: ShrinkSetting): Promise<RenderedPage> {
          const page = await pdf.getPage(index + 1);
          let handle: CanvasHandle | null = null;
          try {
            const natural = page.getViewport({ scale: 1 });
            const scale = Math.min(setting.width / natural.width, MAX_PAGE_HEIGHT / natural.height);
            const viewport = page.getViewport({ scale });
            handle = makeCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
            await page.render({
              canvas: handle.canvas,
              viewport,
              background: PAGE_BACKGROUND,
            }).promise;
            const jpeg = await handle.jpeg(setting.quality);
            return { jpeg, widthPoints: natural.width, heightPoints: natural.height };
          } finally {
            handle?.release();
            page.cleanup();
          }
        },
        close: () => task.destroy(),
      };
    },

    async build(pages: readonly RenderedPage[]): Promise<Uint8Array> {
      const { PDFDocument } = await import("pdf-lib");
      const copy = await PDFDocument.create();
      for (const page of pages) {
        const picture = await copy.embedJpg(page.jpeg);
        const sheet = copy.addPage([page.widthPoints, page.heightPoints]);
        /* eslint-disable id-length -- pdf-lib names the corner of a picture `x` and `y` */
        sheet.drawImage(picture, {
          x: 0,
          y: 0,
          width: page.widthPoints,
          height: page.heightPoints,
        });
        /* eslint-enable id-length */
      }
      return copy.save();
    },
  };
}
