/**
 * The brochure PDF of the AI fill-in (builder posting plan, PR 8, ADR-258): the limits and the checks that need no
 * server, so the browser (to tell the builder at once) and the server (the real check) share them. The file is data from
 * outside, never instructions (R-AI-09).
 */

/** The largest brochure, in bytes: the same 10 MB as the brochure box, and the temporary bucket's own limit. */
export const FILL_PDF_MAX_BYTES = 10 * 1024 * 1024;
/** The most pages a brochure may have. A cap that protects against a surprise bill (plan section 4, "PDF input"). */
export const FILL_PDF_MAX_PAGES = 30;
/**
 * The largest brochure the browser will take in to make smaller (ADR-258, "Shrinking in the browser"). The library reads
 * the whole file into memory, and a cheap phone has little of it, so this is a cap for the original, not the upload's
 * (that stays `FILL_PDF_MAX_BYTES`). A real 9-page brochure with full-size pictures is about 22 MB.
 */
export const FILL_PDF_SOURCE_MAX_BYTES = 60 * 1024 * 1024;
/**
 * The most characters of the brochure's own words that go to the server (and from there to the model). A 9-page brochure
 * holds about 6,000; 30 pages stay far below this. Longer text is cut by the browser, and the server refuses more.
 */
export const FILL_PDF_TEXT_MAX = 40_000;
/** Fewer characters than this is no text at all (a scanned brochure may still hold a page number or two). */
const FILL_PDF_TEXT_MIN = 20;
/** The temporary private bucket; the same name as the media feature's sweep constant (a feature does not import another's). */
export const AI_UPLOAD_BUCKET = "builder-ai-uploads";
/** The prompt's version for a brochure, so its numbers can be told from pasted text's. */
export const FILL_PDF_PROMPT_VERSION = "builder-fill-pdf-2";
/** The name the model sees: never the builder's own file name, which may hold a person's name. */
export const FILL_PDF_FILENAME = "brochure.pdf";

const ID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

/** The path the browser must have used: the person's own folder, then one file id and `.pdf`. Nothing else is read. */
export function aiUploadPathOk(path: string, userId: string): boolean {
  return new RegExp(`^${userId.toLowerCase()}/${ID}\\.pdf$`, "u").test(path);
}

/** A new path for an upload, in the person's own folder. */
export function newAiUploadPath(userId: string): string {
  return `${userId}/${crypto.randomUUID()}.pdf`;
}

/**
 * The brochure's own words as they are used on the server (R-AI-09: data, never instructions): control characters out,
 * every run of spaces and line breaks made one line break or space, nothing longer than the cap. Fewer than
 * `FILL_PDF_TEXT_MIN` characters is none (`null`): a scanned brochure has no text, and the figure boxes then stay blank.
 */
export function cleanBrochureText(raw: string | null | undefined): string | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw
    .normalize("NFC")
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u2028\u2029\ufffe\uffff]/gu, " ")
    .replace(/[ \t]+/gu, " ")
    .replace(/ ?\n[ \n]*/gu, "\n")
    .trim()
    .slice(0, FILL_PDF_TEXT_MAX)
    .trim();
  return cleaned.length < FILL_PDF_TEXT_MIN ? null : cleaned;
}

/** The first bytes of every PDF. */
const MAGIC = [0x25, 0x50, 0x44, 0x46, 0x2d]; // %PDF-

/** True when the bytes start like a PDF (`%PDF-`). */
export function hasPdfHeader(bytes: Uint8Array): boolean {
  return bytes.byteLength >= MAGIC.length && MAGIC.every((value, index) => bytes[index] === value);
}

export type PdfCheck = "ok" | "not_pdf" | "too_big" | "too_long";

/**
 * How many pages the file says it has, as far as can be told without reading the whole format: the page objects that
 * are written in plain text. A file that packs its page tree into compressed object streams shows none, and is then let
 * through (the size cap still holds). So this is a guard against an obviously long brochure, not an exact count.
 */
export function countPagesRoughly(bytes: Uint8Array): number {
  const text = new TextDecoder("latin1").decode(bytes);
  return (text.match(/\/Type\s*\/Page(?![A-Za-z])/gu) ?? []).length;
}

/** The checks of one file, in the order the builder would want to hear them. */
export function checkPdf(bytes: Uint8Array): PdfCheck {
  if (bytes.byteLength > FILL_PDF_MAX_BYTES) return "too_big";
  if (!hasPdfHeader(bytes)) return "not_pdf";
  return countPagesRoughly(bytes) > FILL_PDF_MAX_PAGES ? "too_long" : "ok";
}
