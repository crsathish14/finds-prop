"use client";

/**
 * LegalMarkdownFields: the paste box of the admin's legal editor, with what the conversion changed and what it refused.
 * Purpose: the whole of what the admin types to change the Privacy Policy, the Terms of Use or the Refund policy
 *   (ADR-240): one box for the page as Markdown, a list of what the reading of the text changed (so nothing is lost
 *   quietly), a list of problems that stop a save, the few lines of Markdown the page understands, and a button that
 *   copies a prompt for an AI tool so it writes Markdown this box accepts. Owner: design system. It keeps only whether
 *   the prompt was copied; the text, the conversion and the saving are the page's (props).
 * Props: markdown (the text in the box), onChange (the new text), warnings (what was changed, one sentence each, already
 *   translated), errors (what stops a save, one sentence each, already translated), problem (one message the server gave
 *   about the box, optional), aiPrompt (the text a writer gives an AI tool), disabled (while saving), waiting (the
 *   preview has not caught up with the typing yet), maxLength, words, className.
 * Responsive: one column at every width, no sideways scroll; the box is as tall as a screen and can be resized.
 * Accessibility: the box has a visible label tied to its hint and its problem; the problems and the changes are lists
 *   inside alerts (an alert for problems is read at once); a short hidden status line says how many changes and problems
 *   there are; the copy button says what it did in a polite status line; a problem has an icon and words, not colour
 *   alone.
 * States: empty, typed, with changes, with problems, a refused save (problem), disabled while saving, prompt copied or
 *   not copied.
 * Dependencies: FormSection, FormField, Textarea, Alert, Button, Icon, VisuallyHidden, cn. Tests:
 *   legal-markdown-fields.test.tsx; Design Lab "Site content" (ADR-240).
 * UX reference: none; it follows the blog's paste screen (ADR-172) and the Site content patterns. Every word is
 *   unapproved.
 */
import { Copy } from "lucide-react";
import { useState } from "react";
import { Alert } from "@/components/patterns/alert";
import { FormField } from "@/components/patterns/form-field";
import { FormSection } from "@/components/patterns/form-section";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Textarea } from "@/components/ui/textarea";
import { VisuallyHidden } from "@/components/ui/visually-hidden";
import { cn } from "@/lib/cn";

type LegalMarkdownWords = {
  paste: { title: string; description: string; label: string; hint: string; placeholder: string };
  help: { summary: string; items: readonly string[] };
  ai: {
    intro: string;
    copy: string;
    copied: string;
    copyFailed: string;
    show: string;
    promptLabel: string;
  };
  errors: { title: string };
  warnings: { title: string };
  /** Said (to screen readers only): how many changes and problems the text has now, already counted and translated. */
  status: string;
};

type LegalMarkdownFieldsProps = {
  markdown: string;
  onChange: (next: string) => void;
  warnings: readonly string[];
  errors: readonly string[];
  problem?: string | undefined;
  aiPrompt: string;
  disabled?: boolean;
  waiting?: boolean;
  maxLength?: number;
  words: LegalMarkdownWords;
  className?: string;
};

function LegalMarkdownFields({
  markdown,
  onChange,
  warnings,
  errors,
  problem,
  aiPrompt,
  disabled = false,
  waiting = false,
  maxLength,
  words,
  className,
}: LegalMarkdownFieldsProps) {
  const [copied, setCopied] = useState<"no" | "yes" | "failed">("no");

  const copyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(aiPrompt);
      setCopied("yes");
    } catch {
      setCopied("failed");
    }
  };

  return (
    <FormSection
      id="legal-markdown"
      title={words.paste.title}
      description={words.paste.description}
      {...(className === undefined ? {} : { className })}
    >
      <details className="text-small">
        <summary className="cursor-pointer font-medium text-ink">{words.help.summary}</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-muted">
          {words.help.items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </details>

      <div className="flex flex-col gap-3 rounded-lg border border-line bg-canvas-sunken p-3">
        <p className="text-small text-muted">{words.ai.intro}</p>
        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            iconStart={<Icon icon={Copy} />}
            onClick={() => void copyPrompt()}
          >
            {words.ai.copy}
          </Button>
          <span role="status" className="text-small text-muted">
            {copied === "yes" ? words.ai.copied : copied === "failed" ? words.ai.copyFailed : ""}
          </span>
        </div>
        <details className="text-small">
          <summary className="cursor-pointer font-medium text-ink">{words.ai.show}</summary>
          <pre
            tabIndex={0}
            aria-label={words.ai.promptLabel}
            className="mt-2 max-h-72 overflow-auto rounded-lg border border-line bg-surface p-3 text-caption whitespace-pre-wrap text-muted"
          >
            {aiPrompt}
          </pre>
        </details>
      </div>

      <FormField
        label={words.paste.label}
        hint={words.paste.hint}
        {...(problem === undefined ? {} : { error: problem })}
      >
        <Textarea
          data-box="markdown"
          rows={24}
          spellCheck
          value={markdown}
          disabled={disabled}
          placeholder={words.paste.placeholder}
          {...(maxLength === undefined ? {} : { maxLength })}
          className={cn("min-h-96 font-mono text-small")}
          aria-busy={waiting}
          onChange={(event) => {
            onChange(event.target.value);
          }}
        />
      </FormField>

      <VisuallyHidden>
        <span role="status">{words.status}</span>
      </VisuallyHidden>

      {errors.length > 0 ? (
        <Alert tone="danger" title={words.errors.title}>
          <ul className="list-disc space-y-1 pl-5">
            {errors.map((text, place) => (
              <li key={`${place}-${text}`}>{text}</li>
            ))}
          </ul>
        </Alert>
      ) : null}
      {warnings.length > 0 ? (
        <Alert tone="warning" title={words.warnings.title}>
          <ul className="list-disc space-y-1 pl-5">
            {warnings.map((text, place) => (
              <li key={`${place}-${text}`}>{text}</li>
            ))}
          </ul>
        </Alert>
      ) : null}
    </FormSection>
  );
}

export { LegalMarkdownFields };
export type { LegalMarkdownFieldsProps, LegalMarkdownWords };
