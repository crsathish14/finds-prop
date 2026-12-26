/**
 * One rule for comparing the places visitors and developers type (shared by the AI chat and the projects page).
 * Pure: no database, no words, no dependencies.
 */

/**
 * The form two spellings of one locality share: lower case, with everything that is not a letter, a mark or
 * a digit read as one space ("T. Nagar", "T.Nagar" and "t  nagar" are one place). Marks are kept because
 * Tamil vowel signs are marks.
 */
export function localityKey(name: string): string {
  return name
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim();
}
