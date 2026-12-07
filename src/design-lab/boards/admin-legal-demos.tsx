"use client";

import { useState } from "react";
import {
  LegalMarkdownFields,
  type LegalMarkdownWords,
} from "@/components/domain/legal-markdown-fields";
import { LegalMarkdownPreview } from "@/components/domain/legal-markdown-preview";
import { LegalSaveBar } from "@/components/domain/legal-save-bar";
import { buildLegalAiPrompt } from "@/lib/legal-markdown/ai-prompt";
import { convertLegalMarkdown } from "@/lib/legal-markdown/convert";
import { Specimen } from "../frame";

/**
 * The legal editor's paste box in its states (ADR-240): the page as Markdown, what the reading of the text changed and
 * refused, the preview, and the save bar. Plain English text; nothing here goes anywhere. Every word is unapproved.
 */

const WORDS: LegalMarkdownWords = {
  paste: {
    title: "Page text",
    description: "Write or paste the whole page as Markdown. The preview shows how it will read.",
    label: "Page text (Markdown)",
    hint: "Start with a short summary, then use ## for each heading. Plain text only.",
    placeholder: "A short summary of the page.\n\n## First heading\n\nYour text.",
  },
  help: {
    summary: "What the page understands",
    items: [
      "The text before the first ## heading is the summary at the top of the page.",
      "A line that starts with ## is a heading. Each heading needs some text under it.",
      "A line that starts with - is a list item.",
      "A table is written with | between the columns. A line such as Table: What we keep above it names it.",
      "Everything is plain text. Bold, pictures and HTML are not kept, and a link is written out with its address in brackets.",
    ],
  },
  ai: {
    intro:
      "Wrote the page with an AI tool? Copy this prompt, give it to the tool with your text, then paste what it returns here.",
    copy: "Copy the AI prompt",
    copied: "Prompt copied.",
    copyFailed: "The prompt could not be copied. Show it below and copy it by hand.",
    show: "Show the prompt",
    promptLabel: "The AI prompt",
  },
  errors: { title: "Fix these before you save" },
  warnings: { title: "2 things were changed when reading the text" },
  status: "2 changes and 0 problems in the text.",
};

const FILLED = `We ask for little and keep it safe. Here is what we keep and why.

## Who we are

findsprop helps people in Tamil Nadu find homes. Write to us at help@example.com.

## What we keep

- Your mobile number, to sign you in
- Your email address, to reply to you

Table: What we keep and for how long

| What | Why | How long |
| --- | --- | --- |
| Mobile number | To sign you in | Until you delete your account |
| Enquiry | To pass your question on | Two years |
`;

const MARKED = `We never **sell** your details. See [the Terms](https://example.com/terms).

## Who we are

> A quote becomes a paragraph.

### A small heading

1. First
2. Second
`;

function Editor({
  initial,
  disabled = false,
  problem,
  errors = [],
  warnings = [],
}: {
  initial: string;
  disabled?: boolean;
  problem?: string;
  errors?: string[];
  warnings?: string[];
}) {
  const [markdown, setMarkdown] = useState(initial);
  const read = convertLegalMarkdown(markdown);
  return (
    <div className="grid w-full gap-6 lg:grid-cols-2">
      <LegalMarkdownFields
        markdown={markdown}
        onChange={setMarkdown}
        warnings={warnings}
        errors={errors}
        {...(problem === undefined ? {} : { problem })}
        aiPrompt={buildLegalAiPrompt()}
        disabled={disabled}
        words={WORDS}
      />
      <LegalMarkdownPreview
        document={markdown.trim() === "" ? null : read.document}
        emptyText="Nothing to show yet. Write or paste the page text."
      />
    </div>
  );
}

const SAVE_NOTE =
  "Save draft keeps your changes private. Publish makes this text live and raises the version.";
const SAVE_WORDS = {
  discard: "Discard",
  saveDraft: "Save draft",
  publish: "Publish",
  saving: "Saving",
};

export function LegalMarkdownFieldsDemo() {
  return (
    <div className="flex flex-col gap-10">
      <Specimen label="The save bar: Discard, Save draft and Publish (a phone puts the note above the buttons)">
        <div className="w-full max-w-4xl">
          <LegalSaveBar
            note={SAVE_NOTE}
            words={SAVE_WORDS}
            sticky={false}
            onDiscard={() => undefined}
            onPublish={() => undefined}
          />
        </div>
      </Specimen>
      <Specimen label="The save bar while a draft is being saved: Publish is off">
        <div className="w-full max-w-4xl">
          <LegalSaveBar
            note={SAVE_NOTE}
            words={SAVE_WORDS}
            saving="draft"
            sticky={false}
            onDiscard={() => undefined}
            onPublish={() => undefined}
          />
        </div>
      </Specimen>
      <Specimen label="The save bar while publishing: Save draft is off">
        <div className="w-full max-w-4xl">
          <LegalSaveBar
            note={SAVE_NOTE}
            words={SAVE_WORDS}
            saving="publish"
            sticky={false}
            onDiscard={() => undefined}
            onPublish={() => undefined}
          />
        </div>
      </Specimen>
      <Specimen label="A page filled, with its preview beside it (type in the box)">
        <Editor initial={FILLED} />
      </Specimen>
      <Specimen label="A new page: nothing typed yet">
        <Editor initial="" />
      </Specimen>
      <Specimen label="Changes: bold, a link, a quote, a small heading and a numbered list were made plain">
        <Editor
          initial={MARKED}
          warnings={[
            "1 bold, italic or code marks were taken off. The page is plain text.",
            "Line 1: a link was written out as words with its address in brackets.",
            "Line 5: a quote was made a normal paragraph.",
          ]}
        />
      </Specimen>
      <Specimen label="Problems: no summary and a heading with nothing under it (Save draft and Publish are off)">
        <Editor
          initial={"## Who we are\n\n## What we keep\n"}
          errors={[
            "Write one short summary paragraph before the first ## heading.",
            "Line 1: this heading has nothing under it.",
          ]}
        />
      </Specimen>
      <Specimen label="A refused save: the server's message sits on the box">
        <Editor initial={FILLED} problem="Section 2, What we keep: This field is required." />
      </Specimen>
      <Specimen label="While saving: the box and the buttons are off">
        <Editor initial={FILLED} disabled />
      </Specimen>
    </div>
  );
}
