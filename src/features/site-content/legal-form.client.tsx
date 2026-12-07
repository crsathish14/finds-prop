"use client";

import { useTranslations } from "next-intl";
import { useDeferredValue, useMemo, useState, type FormEvent } from "react";
import { LegalMarkdownFields } from "@/components/domain/legal-markdown-fields";
import { LegalMarkdownPreview } from "@/components/domain/legal-markdown-preview";
import { LegalSaveBar } from "@/components/domain/legal-save-bar";
import { SiteContentLayout } from "@/components/domain/site-content-layout";
import { Alert } from "@/components/patterns/alert";
import type { Translate } from "@/lib/format";
import { buildLegalAiPrompt } from "@/lib/legal-markdown/ai-prompt";
import { convertLegalMarkdown } from "@/lib/legal-markdown/convert";
import { LEGAL_MD_LIMITS } from "@/lib/legal-markdown/limits";
import { legalToMarkdown } from "@/lib/legal-markdown/serialize";
import {
  errorText,
  payloadOf,
  problemLines,
  warningText,
  type LegalEditorKind,
  type LegalPageText,
} from "./legal-form";
import {
  useSaveFlow,
  useScrollToProblems,
  useSiteContentFrame,
  type SaveContent,
} from "./save-flow.client";

export type LegalFormProps = {
  kind: LegalEditorKind;
  initial: {
    /** What the box starts with: the working copy, else the live text, else the text in code. */
    document: LegalPageText;
    /** True when a working copy has been saved but not published. */
    hasUnpublishedChanges: boolean;
    /** The live version, or null while visitors still see the placeholder text from code. */
    published: { updated: string | null; version: string | null } | null;
  };
  /** The save action. */
  save: SaveContent;
};

const AI_PROMPT = buildLegalAiPrompt();

/**
 * The admin's Privacy Policy and Terms of Use pages (ADR-151, part C; the way the text is written is ADR-240). The text
 * is one Markdown box, opened on what is saved (written back as Markdown) and read again as the admin types: the
 * preview and the lists of changes and problems follow it. Save draft (kept private: visitors still read the live
 * text) and Publish (live now, with today's date and the next version) are the bar's, off while the text has a problem
 * and while a save is pending, because a repeated Publish would raise the version twice. The text is converted again
 * when a save is pressed, so what is sent is always what the box holds; the server then checks it with the same rules.
 * Discard puts the box back to what was loaded. The page is read again after every save.
 */
export function LegalForm({ kind, initial, save }: LegalFormProps) {
  const translate = useTranslations("admin.siteContent");
  const everything = useTranslations() as unknown as Translate;
  const frame = useSiteContentFrame(kind);
  const flow = useSaveFlow(save, {
    title: translate("legal.saved.draft.title"),
    text: translate("legal.saved.draft.text"),
  });
  const loaded = useMemo(() => legalToMarkdown(initial.document), [initial.document]);
  const [markdown, setMarkdown] = useState(loaded);
  const [problem, setProblem] = useState<string | undefined>(undefined);
  const [mode, setMode] = useState<"draft" | "publish" | null>(null);
  const alertAt = useScrollToProblems(problem === undefined ? {} : { problem });

  // The preview follows the typing a moment behind, so a long policy never makes typing stutter.
  const shown = useDeferredValue(markdown);
  const waiting = shown !== markdown;
  const read = useMemo(() => convertLegalMarkdown(shown), [shown]);

  const send = async (publish: boolean) => {
    if (flow.saving) return;
    // The text is read again here, not taken from the preview, which may be a keystroke behind.
    const now = convertLegalMarkdown(markdown);
    if (now.errors.length > 0) return;
    setMode(publish ? "publish" : "draft");
    try {
      const found = await flow.submit(
        payloadOf(kind, now.document, publish),
        publish
          ? {
              title: translate("legal.saved.published.title"),
              text: translate("legal.saved.published.text"),
            }
          : undefined,
      );
      setProblem(
        Object.keys(found).length === 0
          ? undefined
          : problemLines(everything, now.document, found).join(" "),
      );
    } finally {
      setMode(null);
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void send(false);
  };

  const warnings = read.warnings.map((note) => warningText(everything, note));
  const errors = read.errors.map((note) => errorText(everything, note));
  const empty = markdown.trim() === "";

  const status = initial.published
    ? initial.published.version && initial.published.updated
      ? translate("legal.status.live", {
          version: initial.published.version,
          updated: initial.published.updated,
        })
      : translate("legal.status.liveNoDate")
    : translate("legal.status.placeholder");

  // Each page names itself with its own words, written out one by one (the messages check does not follow built keys).
  const heading = {
    privacy: {
      title: translate("legal.privacy.title"),
      description: translate("legal.privacy.description"),
    },
    terms: {
      title: translate("legal.terms.title"),
      description: translate("legal.terms.description"),
    },
    refund: {
      title: translate("legal.refund.title"),
      description: translate("legal.refund.description"),
    },
  }[kind];

  return (
    <form onSubmit={submit} noValidate>
      <SiteContentLayout
        title={heading.title}
        description={heading.description}
        tabs={frame.tabs}
        tabsLabel={frame.tabsLabel}
        previewLabel={frame.previewLabel}
        preview={
          <LegalMarkdownPreview
            document={empty ? null : read.document}
            emptyText={translate("legal.markdown.preview.empty")}
          />
        }
        top={
          <div className="flex flex-col gap-3">
            {problem === undefined ? null : (
              <div ref={alertAt} tabIndex={-1}>
                <Alert tone="danger" title={translate("legal.markdown.refused")}>
                  {problem}
                </Alert>
              </div>
            )}
            <Alert tone={initial.hasUnpublishedChanges ? "warning" : "info"}>
              {status}
              {initial.hasUnpublishedChanges ? ` ${translate("legal.status.unpublished")}` : ""}
            </Alert>
          </div>
        }
        footer={
          <LegalSaveBar
            note={translate("legal.save.note")}
            words={{
              discard: translate("legal.save.discard"),
              saveDraft: translate("legal.save.saveDraft"),
              publish: translate("legal.save.publish"),
              saving: translate("legal.save.saving"),
            }}
            saving={mode}
            disabled={empty || errors.length > 0}
            onDiscard={() => {
              setMarkdown(loaded);
              setProblem(undefined);
            }}
            onPublish={() => void send(true)}
          />
        }
      >
        <LegalMarkdownFields
          markdown={markdown}
          onChange={(next) => {
            setMarkdown(next);
            setProblem(undefined);
          }}
          warnings={warnings}
          errors={errors}
          aiPrompt={AI_PROMPT}
          disabled={flow.saving}
          waiting={waiting}
          maxLength={LEGAL_MD_LIMITS.input}
          words={{
            paste: {
              title: translate("legal.markdown.paste.title"),
              description: translate("legal.markdown.paste.description"),
              label: translate("legal.markdown.paste.label"),
              hint: translate("legal.markdown.paste.hint"),
              placeholder: translate("legal.markdown.paste.placeholder"),
            },
            help: {
              summary: translate("legal.markdown.help.title"),
              items: [
                translate("legal.markdown.help.itemSummary"),
                translate("legal.markdown.help.itemHeading"),
                translate("legal.markdown.help.itemList"),
                translate("legal.markdown.help.itemTable"),
                translate("legal.markdown.help.itemPlain"),
              ],
            },
            ai: {
              intro: translate("legal.markdown.ai.intro"),
              copy: translate("legal.markdown.ai.copy"),
              copied: translate("legal.markdown.ai.copied"),
              copyFailed: translate("legal.markdown.ai.copyFailed"),
              show: translate("legal.markdown.ai.show"),
              promptLabel: translate("legal.markdown.ai.promptLabel"),
            },
            errors: { title: translate("legal.markdown.errors.title") },
            warnings: {
              title: translate("legal.markdown.warnings.title", { count: warnings.length }),
            },
            status: translate("legal.markdown.status", {
              changes: warnings.length,
              problems: errors.length,
            }),
          }}
        />
      </SiteContentLayout>
    </form>
  );
}
