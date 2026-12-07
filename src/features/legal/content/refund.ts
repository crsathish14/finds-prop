import type { LegalDocument } from "../types";

/**
 * The Refund policy. PLACEHOLDER TEXT (DEC-25, ADR-240): the headings are a simple layout; every bracketed sentence is
 * where the owner's text goes. The app takes no payments itself, so what is refunded (sponsor ads, featured listings)
 * and when is the owner's to say. Set `draft` to false by publishing the final text in the admin's Refund policy page.
 */
export const REFUND: LegalDocument = {
  kind: "refund",
  draft: true,
  updated: null,
  version: null,
  summary:
    "[A short plain-language summary goes here: when we give your money back and how to ask.]",
  sections: [
    {
      id: "what-this-covers",
      heading: "What this covers",
      blocks: [{ type: "paragraph", text: "[Which payments this policy is about.]" }],
    },
    {
      id: "when-we-refund",
      heading: "When we refund",
      blocks: [{ type: "list", items: ["[Case one]", "[Case two]"] }],
    },
    {
      id: "when-we-do-not-refund",
      heading: "When we do not refund",
      blocks: [{ type: "list", items: ["[Case one]", "[Case two]"] }],
    },
    {
      id: "how-to-ask",
      heading: "How to ask for a refund",
      blocks: [{ type: "paragraph", text: "[Who to write to, what to include, and by when.]" }],
    },
    {
      id: "how-long-it-takes",
      heading: "How long it takes",
      blocks: [{ type: "paragraph", text: "[How long a refund takes and how it is paid back.]" }],
    },
  ],
};
