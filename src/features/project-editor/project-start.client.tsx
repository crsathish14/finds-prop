"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { ChoiceCards } from "@/components/domain/choice-cards";
import type { ProjectFieldName, ProjectFieldValues } from "@/components/domain/project-fields";
import { ProjectStepFrame } from "@/components/domain/project-step-frame";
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
import { FreshOnReopen } from "./fresh-on-reopen.client";
import { ProjectChat, type ProjectChatProps } from "./project-chat.client";
import { ProjectWizard, type ProjectWizardProps } from "./project-wizard.client";

/** The paste and brochure options come from `AiFillConfig` (the page hands in the server's own limits). */
export type ProjectStartProps = AiFillConfig & {
  /** The wizard it opens when the person chooses the steps or the text has filled them. */
  wizard: ProjectWizardProps;
  /** The chat option (ADR-259): the chat's server actions. Left out, the option is not shown. */
  chat?: Omit<ProjectChatProps, "onOpen">;
};

type Choice = "steps" | "paste" | "upload" | "chat";

/**
 * The start screen of a new project (builder posting plan, PR 7, ADR-257): fill the steps by hand, or paste the details
 * and let the AI fill them. It exists only while `FLAG_BUILDER_AI` is on (the page decides); off, the wizard opens at
 * once as before. The AI never saves or sends anything: it opens the wizard with boxes filled and marked "Check this".
 */
export function ProjectStart(props: ProjectStartProps) {
  // A page shown again starts again (ADR-256, Part 5): Next.js keeps a page the person left, with the choice made.
  return (
    <FreshOnReopen>
      <ProjectStartScreen {...props} />
    </FreshOnReopen>
  );
}

function ProjectStartScreen({ wizard, chat, ...config }: ProjectStartProps) {
  const words = useTranslations("builderPortal.postProject.ai.start");
  const { textMin, textMax, perDay } = config;
  const pdfSourceMaxBytes = config.pdfSourceMaxBytes ?? FILL_PDF_SOURCE_MAX_BYTES;
  const pdfMaxPages = config.pdfMaxPages ?? PDF_MAX_PAGES_DEFAULT;
  const [choice, setChoice] = useState<Choice>("steps");
  const [text, setText] = useState("");
  const [pdf, setPdf] = useState<File | null>(null);
  // Once the chat has been opened it stays mounted (hidden when another option is shown), so a conversation is not lost.
  const [chatSeen, setChatSeen] = useState(false);
  const [opened, setOpened] = useState<{
    values: Partial<ProjectFieldValues>;
    marks: ProjectFieldName[];
  } | null>(null);
  const open = (values: Partial<ProjectFieldValues>, marks: ProjectFieldName[]) =>
    setOpened({ values, marks });
  const { working, preparing, progress, notice, setNotice, acceptPdf, fillText, fillBrochure } =
    useAiFill(config, open);

  if (opened !== null) {
    return <ProjectWizard {...wizard} initialValues={opened.values} checkThis={opened.marks} />;
  }

  const readyToPaste = text.trim().length >= textMin;
  const canUpload = canUploadBrochure(config);
  // The hint quotes the largest brochure that can be chosen; a larger one than the upload limit is made smaller first.
  const megabytes = Math.round(pdfSourceMaxBytes / (1024 * 1024));
  const uploadWorking = preparing
    ? progress === null
      ? words("upload.preparing")
      : words("upload.preparingPage", { page: progress.page, pages: progress.pages })
    : words("upload.working");

  const choosePdf = (files: File[]) => {
    const file = files[0];
    if (file === undefined) return;
    setPdf(null);
    if (acceptPdf(file)) setPdf(file);
  };

  const notices = (
    <FillNotices
      notice={notice}
      perDay={perDay}
      pdfMaxBytes={pdfSourceMaxBytes}
      pdfMaxPages={pdfMaxPages}
    />
  );

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 py-2 md:py-4">
      <ProjectStepFrame title={words("title")} intro={words("intro")}>
        <ChoiceCards
          legend={words("title")}
          hideLegend
          name="start-choice"
          value={choice}
          onChange={(next) => {
            setChoice(next as Choice);
            if (next === "chat") setChatSeen(true);
            setNotice("none");
          }}
          disabled={working}
          options={[
            { value: "steps", label: words("steps.title"), hint: words("steps.text") },
            { value: "paste", label: words("paste.title"), hint: words("paste.text") },
            ...(canUpload
              ? [{ value: "upload", label: words("upload.title"), hint: words("upload.text") }]
              : []),
            ...(chat !== undefined
              ? [{ value: "chat", label: words("chat.title"), hint: words("chat.text") }]
              : []),
          ]}
        />
        {choice === "paste" ? (
          <div className="flex flex-col gap-4">
            <FormField label={words("paste.label")} hint={words("paste.hint", { max: textMax })}>
              <Textarea
                value={text}
                onChange={(event) => setText(event.target.value)}
                maxLength={textMax}
                rows={8}
                disabled={working}
                placeholder={words("paste.placeholder")}
                counter={`${text.length} / ${textMax}`}
              />
            </FormField>
            {notices}
          </div>
        ) : null}
        {choice === "upload" ? (
          <div className="flex flex-col gap-4">
            <UploadZone
              files={
                pdf === null
                  ? []
                  : [
                      {
                        id: "brochure",
                        name: pdf.name,
                      },
                    ]
              }
              onFiles={choosePdf}
              onRemove={() => {
                if (!working) setPdf(null);
              }}
              accept="application/pdf"
              multiple={false}
              disabled={working}
              labels={{
                title: words("upload.label"),
                hint: words("upload.hint", { size: megabytes, pages: pdfMaxPages }),
                cover: "",
                remove: (name) => words("upload.remove", { name }),
              }}
            />
            <Alert tone="info" title={words("upload.privacyTitle")}>
              {words("upload.privacyText")}
            </Alert>
            {notices}
          </div>
        ) : null}
        {chat !== undefined && chatSeen ? (
          <div hidden={choice !== "chat"}>
            <ProjectChat {...chat} onOpen={(values, marks) => open(values, marks)} />
          </div>
        ) : null}
        <div className="flex" hidden={choice === "chat"}>
          {choice === "steps" ? (
            <Button variant="primary" onClick={() => open({}, [])}>
              {words("continue")}
            </Button>
          ) : choice === "paste" ? (
            <Button
              variant="primary"
              onClick={() => void fillText(text)}
              loading={working}
              disabled={!readyToPaste}
            >
              {working ? words("paste.working") : words("paste.button")}
            </Button>
          ) : (
            <Button
              variant="primary"
              onClick={() => {
                if (pdf !== null) void fillBrochure(pdf);
              }}
              loading={working}
              disabled={pdf === null}
            >
              {working ? uploadWorking : words("upload.button")}
            </Button>
          )}
        </div>
      </ProjectStepFrame>
    </div>
  );
}
