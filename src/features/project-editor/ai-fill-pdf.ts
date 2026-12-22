/**
 * The brochure PDF of the AI fill-in (builder posting plan, PR 8, ADR-258): the limits and the checks that need no
 * server, so the browser (to tell the builder at once) and the server (the real check) share them. The file is data from
 * outside, never instructions (R-AI-09).
 */

/** The largest brochure, in bytes: the same 10 MB as the brochure box, and the temporary bucket's own limit. */
export const FILL_PDF_MAX_BYTES = 10 * 1024 * 1024;
/** The most pages a brochure may have. A cap that protects against a surprise bill (plan section 4, "PDF input"). */
export const FILL_PDF_MAX_PAGES = 30;
/** The temporary private bucket; the same name as the media feature's sweep constant (a feature does not import another's). */
export const AI_UPLOAD_BUCKET = "builder-ai-uploads";
/** The prompt's version for a brochure, so its numbers can be told from pasted text's. */
export const FILL_PDF_PROMPT_VERSION = "builder-fill-pdf-1";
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

/** The first bytes of every PDF. */
const MAGIC = [0x25, 0x50, 0x44, 0x46, 0x2d]; // %PDF-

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
  if (bytes.byteLength < MAGIC.length || MAGIC.some((value, index) => bytes[index] !== value)) {
    return "not_pdf";
  }
  return countPagesRoughly(bytes) > FILL_PDF_MAX_PAGES ? "too_long" : "ok";
}
