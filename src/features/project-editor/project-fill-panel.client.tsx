"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { ChoiceCards } from "@/components/domain/choice-cards";
import type { ProjectFieldName, ProjectFieldValues } from "@/components/domain/project-fields";
import { Alert } from "@/components/patterns/alert";
import { FormField } from "@/components/patterns/form-field";
import { UploadZone } from "@/components/patterns/upload-zone";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { FILL_PDF_SOURCE_MAX_BYTES } from "./ai-fill-pdf";
import {
  canUploadBrochure,
  FillNotices,
  PDF_MAX_PAGES_DEFAULT,
  useAiFill,
  type AiFillConfig,
} from "./ai-fill-runner.client";

type Choice = "paste" | "upload";

export type ProjectFillPanelProps = {
  config: AiFillConfig;
  /** Gets what the AI filled; the wizard puts it into the empty boxes only. */
  onFilled: (values: Partial<ProjectFieldValues>, marks: ProjectFieldName[]) => void;
};

/**
 * "Fill from text or brochure" on the first step of a draft (builder posting plan, section 4). Closed it is one link
 * button; open it offers the pasted text and the brochure, as the start screen does, and the chat is not part of it. It
 * saves nothing and sends nothing: the wizard decides which boxes take the answer (only the empty ones).
 */
export function ProjectFillPanel({ config, onFilled }: ProjectFillPanelProps) {
  const words = useTranslations("builderPortal.postProject.ai.start");
  const draftWords = useTranslations("builderPortal.postProject.ai.draft");
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState<Choice>("paste");
  const [text, setText] = useState("");
  const [pdf, setPdf] = useState<File | null>(null);
  const { working, preparing, progress, notice, setNotice, acceptPdf, fillText, fillBrochure } =
    useAiFill(config, (values, marks) => {
      // Back to the closed link; the next time the panel opens it is empty.
      setOpen(false);
      setText("");
      setPdf(null);
      onFilled(values, marks);
    });
  const canUpload = canUploadBrochure(config);
  // The hint quotes the largest brochure that can be chosen; a larger one than the upload limit is made smaller first.
  const pdfSourceMaxBytes = config.pdfSourceMaxBytes ?? FILL_PDF_SOURCE_MAX_BYTES;
  const pdfMaxPages = config.pdfMaxPages ?? PDF_MAX_PAGES_DEFAULT;

  const uploadWorking = preparing
    ? progress === null
      ? words("upload.preparing")
      : words("upload.preparingPage", { page: progress.page, pages: progress.pages })
    : words("upload.working");

  if (!open) {
    return (
      <div className="flex">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            setNotice("none");
            setOpen(true);
          }}
        >
          {draftWords("open")}
        </Button>
      </div>
    );
  }

  const choosePdf = (files: File[]) => {
    const file = files[0];
    if (file === undefined) return;
    setPdf(null);
    if (acceptPdf(file)) setPdf(file);
  };

  return (
    <section
      aria-label={draftWords("title")}
      className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-4"
    >
      <div className="flex flex-col gap-1">
        <h2 className="text-h3 text-ink">{draftWords("title")}</h2>
        <p className="text-small text-muted">{draftWords("text")}</p>
      </div>
      {canUpload ? (
        <ChoiceCards
          legend={draftWords("title")}
          hideLegend
          name="draft-fill-choice"
          value={choice}
          onChange={(next) => {
            setChoice(next as Choice);
            setNotice("none");
          }}
          disabled={working}
          options={[
            { value: "paste", label: words("paste.title"), hint: words("paste.text") },
            { value: "upload", label: words("upload.title"), hint: words("upload.text") },
          ]}
        />
      ) : null}
      {choice === "paste" || !canUpload ? (
        <FormField label={words("paste.label")} hint={words("paste.hint", { max: config.textMax })}>
          <Textarea
            value={text}
            onChange={(event) => setText(event.target.value)}
            maxLength={config.textMax}
            rows={8}
            disabled={working}
            placeholder={words("paste.placeholder")}
            counter={`${text.length} / ${config.textMax}`}
          />
        </FormField>
      ) : (
        <div className="flex flex-col gap-4">
          <UploadZone
            files={pdf === null ? [] : [{ id: "brochure", name: pdf.name }]}
            onFiles={choosePdf}
            onRemove={() => {
              if (!working) setPdf(null);
            }}
            accept="application/pdf"
            multiple={false}
            disabled={working}
            labels={{
              title: words("upload.label"),
              hint: words("upload.hint", {
                size: Math.round(pdfSourceMaxBytes / (1024 * 1024)),
                pages: pdfMaxPages,
              }),
              cover: "",
              remove: (name) => words("upload.remove", { name }),
            }}
          />
          <Alert tone="info" title={words("upload.privacyTitle")}>
            {words("upload.privacyText")}
          </Alert>
        </div>
      )}
      <FillNotices
        notice={notice}
        perDay={config.perDay}
        pdfMaxBytes={pdfSourceMaxBytes}
        pdfMaxPages={pdfMaxPages}
      />
      <div className="flex flex-wrap gap-3">
        {choice === "paste" || !canUpload ? (
          <Button
            variant="secondary"
            onClick={() => void fillText(text)}
            loading={working}
            disabled={text.trim().length < config.textMin}
          >
            {working ? words("paste.working") : draftWords("pasteButton")}
          </Button>
        ) : (
          <Button
            variant="secondary"
            onClick={() => {
              if (pdf !== null) void fillBrochure(pdf);
            }}
            loading={working}
            disabled={pdf === null}
          >
            {working ? uploadWorking : draftWords("uploadButton")}
          </Button>
        )}
        <Button variant="ghost" disabled={working} onClick={() => setOpen(false)}>
          {draftWords("close")}
        </Button>
      </div>
    </section>
  );
}
