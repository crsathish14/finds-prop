import { LEGAL_MD_LIMITS as LIMITS } from "./limits";

/**
 * The prompt an admin pastes into any AI assistant, with their policy, to get back Markdown the legal paste box accepts
 * (ADR-240; the blog's paste flow does the same, ADR-173). It is code and not a translated message because it is an
 * instruction to a machine, in English, whatever language the admin screen is in. Every limit in it is read from the
 * same constants the converter uses, so the prompt cannot drift from the rules; a test converts the example below with
 * no change reported. The prompt asks for plain, simple wording because the owner wants these pages easy to read; it does
 * not write or check the legal content (DEC-25): that stays the owner's and the lawyer's.
 */

const number = (value: number): string => value.toLocaleString("en-US");

/** A short policy in exactly the format the prompt asks for. Also what the test converts. */
export const LEGAL_AI_PROMPT_EXAMPLE = `# Example policy

One or two plain sentences that say what this page is about and who it is for.

## Who we are

findsprop is run by the company named here. Write to us at help@example.com.

## What we keep

- Your mobile number
- Your email address

Table: What we keep and for how long

| What | Why | How long |
| --- | --- | --- |
| Mobile number | To sign you in | Until you delete your account |
| Enquiry | To pass your question on | Two years |

## Your choices

You can ask us to delete your details. See https://example.com/terms for the full rules.
`;

/** The text a writer gives an AI tool, followed by their own policy. */
export function buildLegalAiPrompt(): string {
  return `Rewrite the policy below as Markdown for a website page. Keep my meaning and my facts; do not add legal claims I did not make, and do not invent names, addresses or numbers. Use short sentences and everyday words a customer understands.

Follow these rules exactly, because the page reads only this much Markdown:

1. Start with one "# Title" line. Then write one short summary paragraph (at most ${number(LIMITS.summary)} characters, a single paragraph, no list or table). The summary comes before the first "##" heading.
2. Write each part of the policy as a "## Heading" (at most ${number(LIMITS.heading)} characters). Use "##" only; do not use "###" or deeper headings. Use at most ${number(LIMITS.sections)} headings, and put something under every heading.
3. Under a heading use only: plain paragraphs (at most ${number(LIMITS.paragraph)} characters each), bullet lists written with "- " (at most ${number(LIMITS.listItems)} items, each at most ${number(LIMITS.listItem)} characters), and tables. Do not nest lists. Do not number lists; write bullets.
4. A table has a header row, a separator row of "---", and at most ${LIMITS.columns} columns and ${LIMITS.rows} rows, each cell at most ${number(LIMITS.cell)} characters, none empty. Put a line "Table: what the table shows" right above it.
5. Plain text only: no bold, italic, code, quotes, images, HTML, horizontal rules or footnotes. Write a web address or an email address in full as plain text, not as a link.
6. Put at most ${LIMITS.blocks} paragraphs, lists and tables under one heading.

Here is a short example of exactly the format I want:

${LEGAL_AI_PROMPT_EXAMPLE}
Now rewrite my policy in that format. Reply with the Markdown only.

My policy:
`;
}
