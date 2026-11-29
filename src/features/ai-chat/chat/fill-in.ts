/**
 * Reply buttons with a blank (owner, 29 Nov 2026): a suggestion such as "My budget is ₹___ per month" cannot be sent
 * as it is. Pressing it puts the words in the message box with the blank selected, so the customer types the value
 * over it and sends the message themself. A button without a blank still sends its words at once.
 */

/** Two or more underscores in a row stand for a value the customer fills in. */
const BLANK = /_{2,}/u;

/** Where the first blank sits in a reply's words, or null when the words are complete. */
export function blankIn(text: string): { start: number; end: number } | null {
  const match = BLANK.exec(text);
  return match === null ? null : { start: match.index, end: match.index + match[0].length };
}
