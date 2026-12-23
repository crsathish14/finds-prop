import {
  cleanBrochureText,
  FILL_PDF_MAX_BYTES,
  FILL_PDF_MAX_PAGES,
  FILL_PDF_SOURCE_MAX_BYTES,
  FILL_PDF_TEXT_MAX,
  hasPdfHeader,
} from "./ai-fill-pdf";

/**
 * Makes a brochure small enough for the AI fill-in in the builder's own browser, and reads its words (ADR-258, "Shrinking
 * in the browser"). The original never leaves the computer when it is over the upload limit: each page is drawn as a
 * picture, the pictures are written into a new, small PDF, and only that copy goes through the normal upload path. The
 * brochure's own words are read first, because the small copy has no text layer: the server uses them to check the price,
 * deposit, maintenance, handover month and RERA number (a scanned brochure has none, and those boxes stay blank).
 *
 * This file holds the decisions and no library, so it is small and a test runs it with a fake engine. The two libraries
 * (`pdfjs-dist` to read and draw, `pdf-lib` to write) sit in `brochure-engine.ts`, which is loaded only when a brochure has
 * been chosen, so the main bundle does not grow.
 */

/** One picture size to try: the width of a page in pixels, and the JPEG quality from 0 to 1. */
export interface ShrinkSetting {
  readonly width: number;
  readonly quality: number;
}

/**
 * Tried in order until the copy fits. The first is what was measured on a real 9-page, 22 MB brochure (0.7 MB; floor-plan
 * dimensions and small amenity words stayed readable). The others are for a long brochure whose pictures are busy.
 */
export const SHRINK_SETTINGS: readonly ShrinkSetting[] = [
  { width: 1200, quality: 0.7 },
  { width: 1000, quality: 0.55 },
  { width: 800, quality: 0.45 },
];

/** One page as a picture, with its own size in points (so the copy has the same page shape as the original). */
export interface RenderedPage {
  readonly jpeg: Uint8Array;
  readonly widthPoints: number;
  readonly heightPoints: number;
}

/** A PDF the engine has opened. `close` frees its memory; it is always called. */
export interface OpenedPdf {
  readonly pageCount: number;
  pageText(index: number): Promise<string>;
  renderPage(index: number, setting: ShrinkSetting): Promise<RenderedPage>;
  close(): Promise<void>;
}

/** What the two libraries do, as far as this file needs: a test gives its own. */
export interface BrochureEngine {
  /** Throws for a file that cannot be read (broken, or locked with a password). */
  open(bytes: Uint8Array): Promise<OpenedPdf>;
  build(pages: readonly RenderedPage[]): Promise<Uint8Array>;
}

/** Why a brochure could not be prepared; the screen has words for each, and offers paste for all of them. */
export type BrochureFailure = "not_pdf" | "too_big" | "too_long" | "cannot_read" | "cannot_shrink";

export type PreparedBrochure =
  | {
      readonly ok: true;
      /** What is uploaded: the person's own file when it already fits, or the small copy. */
      readonly file: Blob;
      /** The brochure's own words, cleaned and limited; `null` when it has none (a scan). */
      readonly text: string | null;
      readonly shrunk: boolean;
    }
  | { readonly ok: false; readonly failure: BrochureFailure };

export interface PrepareOptions {
  /** The upload limit: a file at or under it is sent as it is, a larger one is made smaller. */
  readonly maxBytes?: number;
  readonly maxPages?: number;
  /** The most the browser takes in to work on. */
  readonly sourceMaxBytes?: number;
  /** Told which page is being drawn (1 to `pages`), so the screen can show it. */
  readonly onProgress?: (page: number, pages: number) => void;
  /** Only for a test. The real one loads the libraries on first use. */
  readonly engine?: BrochureEngine;
}

/** The two libraries, loaded now and not before. */
async function loadEngine(): Promise<BrochureEngine> {
  const { createBrochureEngine } = await import("./brochure-engine");
  return createBrochureEngine();
}

/** The words of every page, in order, up to the cap. A page that cannot be read is skipped: the figures then stay blank. */
async function readWords(pdf: OpenedPdf): Promise<string | null> {
  let words = "";
  for (let index = 0; index < pdf.pageCount && words.length < FILL_PDF_TEXT_MAX; index += 1) {
    try {
      words += `${await pdf.pageText(index)}\n\n`;
    } catch {
      // This page's words are lost; the rest still count.
    }
  }
  return cleanBrochureText(words);
}

/**
 * Checks the chosen brochure and gets it ready: reads its words, then either keeps it (it already fits) or makes the
 * smaller copy. Never throws: every failure is a `BrochureFailure`.
 */
export async function prepareBrochure(
  file: File,
  options: PrepareOptions = {},
): Promise<PreparedBrochure> {
  const maxBytes = options.maxBytes ?? FILL_PDF_MAX_BYTES;
  const maxPages = options.maxPages ?? FILL_PDF_MAX_PAGES;
  const sourceMaxBytes = options.sourceMaxBytes ?? FILL_PDF_SOURCE_MAX_BYTES;
  if (file.size > sourceMaxBytes) return { ok: false, failure: "too_big" };

  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await file.arrayBuffer());
  } catch {
    // The browser could not even read the file into memory (a cheap phone, a very large file).
    return { ok: false, failure: "cannot_read" };
  }
  if (!hasPdfHeader(bytes)) return { ok: false, failure: "not_pdf" };

  let engine: BrochureEngine;
  let pdf: OpenedPdf;
  try {
    // A library that cannot be fetched (the connection dropped) or a file it cannot open both end here.
    engine = options.engine ?? (await loadEngine());
    pdf = await engine.open(bytes);
  } catch {
    return { ok: false, failure: "cannot_read" };
  }
  try {
    if (pdf.pageCount > maxPages) return { ok: false, failure: "too_long" };
    if (pdf.pageCount < 1) return { ok: false, failure: "cannot_read" };
    const text = await readWords(pdf);
    if (file.size <= maxBytes) return { ok: true, file, text, shrunk: false };

    for (const setting of SHRINK_SETTINGS) {
      const pages: RenderedPage[] = [];
      for (let index = 0; index < pdf.pageCount; index += 1) {
        options.onProgress?.(index + 1, pdf.pageCount);
        pages.push(await pdf.renderPage(index, setting));
      }
      const copy = await engine.build(pages);
      if (copy.byteLength <= maxBytes) {
        // `slice` makes a plain ArrayBuffer-backed copy, which is what Blob wants.
        const blob = new Blob([copy.slice()], { type: "application/pdf" });
        return { ok: true, file: blob, text, shrunk: true };
      }
    }
    return { ok: false, failure: "cannot_shrink" };
  } catch {
    // Drawing a page failed (memory, a page the library cannot draw): nothing is half-done, nothing was sent.
    return { ok: false, failure: "cannot_read" };
  } finally {
    try {
      await pdf.close();
    } catch {
      // Nothing more can be done for memory the library did not give back.
    }
  }
}
