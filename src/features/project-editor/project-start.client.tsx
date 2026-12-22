"use client";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { ChoiceCards } from "@/components/domain/choice-cards";
import type { ProjectFieldName, ProjectFieldValues } from "@/components/domain/project-fields";
import { ProjectStepFrame } from "@/components/domain/project-step-frame";
import { Alert } from "@/components/patterns/alert";
import { FormField } from "@/components/patterns/form-field";
import { UploadZone } from "@/components/patterns/upload-zone";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { trackAnalyticsEvent } from "@/features/analytics";
import type { ActionResult } from "@/types/action";
import { newAiUploadPath } from "./ai-fill-pdf";
import type { FillDone } from "./ai-fill-schema";
import { createAiUploadStorage, type AiUploadStorage } from "./ai-upload-storage";
import { ProjectChat, type ProjectChatProps } from "./project-chat.client";
import { ProjectWizard, type ProjectWizardProps } from "./project-wizard.client";

/** The shortest and longest pasted text, and the day's number of fill-ins; the page hands them in from the server's own constants. */
export type ProjectStartProps = {
  /** The wizard it opens when the person chooses the steps or the text has filled them. */
  wizard: ProjectWizardProps;
  /** The server action that reads the text (builder or admin). */
  fill: (input: { text: string }) => Promise<ActionResult<FillDone>>;
  textMin: number;
  textMax: number;
  perDay: number;
  /**
   * The brochure option (ADR-258): the server action that reads a PDF already put in the person's own temporary folder,
   * that folder's name (their own id), and the limits. All four, or the option is not shown.
   */
  fillPdf?: (input: { path: string }) => Promise<ActionResult<FillDone>>;
  uploadFolder?: string | null;
  pdfMaxBytes?: number;
  pdfMaxPages?: number;
  /** Only for a test: the temporary upload. The real one is made on first use. */
  uploadStorage?: AiUploadStorage;
  /** The chat option (ADR-259): the chat's server actions. Left out, the option is not shown. */
  chat?: Omit<ProjectChatProps, "onOpen">;
};

type Choice = "steps" | "paste" | "upload" | "chat";
type Notice =
  "none" | "failed" | "limit" | "unavailable" | "notPdf" | "tooBig" | "tooLong" | "uploadFailed";

/**
 * The start screen of a new project (builder posting plan, PR 7, ADR-257): fill the steps by hand, or paste the details
 * and let the AI fill them. It exists only while `FLAG_BUILDER_AI` is on (the page decides); off, the wizard opens at
 * once as before. The AI never saves or sends anything: it opens the wizard with boxes filled and marked "Check this".
 */
export function ProjectStart({
  wizard,
  fill,
  textMin,
  textMax,
  perDay,
  fillPdf,
  uploadFolder,
  pdfMaxBytes = 10 * 1024 * 1024,
  pdfMaxPages = 30,
  uploadStorage,
  chat,
}: ProjectStartProps) {
  const words = useTranslations("builderPortal.postProject.ai.start");
  const [choice, setChoice] = useState<Choice>("steps");
  const [text, setText] = useState("");
  const [pdf, setPdf] = useState<File | null>(null);
  const [working, setWorking] = useState(false);
  // Once the chat has been opened it stays mounted (hidden when another option is shown), so a conversation is not lost.
  const [chatSeen, setChatSeen] = useState(false);
  const [notice, setNotice] = useState<Notice>("none");
  const [opened, setOpened] = useState<{
    values: Partial<ProjectFieldValues>;
    marks: ProjectFieldName[];
  } | null>(null);
  // One call at a time, even before the screen has redrawn: a double press is one paid call.
  const busy = useRef(false);

  if (opened !== null) {
    return <ProjectWizard {...wizard} initialValues={opened.values} checkThis={opened.marks} />;
  }

  const readyToPaste = text.trim().length >= textMin;
  const canUpload =
    fillPdf !== undefined && typeof uploadFolder === "string" && uploadFolder !== "";
  const megabytes = Math.round(pdfMaxBytes / (1024 * 1024));

  const choosePdf = (files: File[]) => {
    const file = files[0];
    if (file === undefined) return;
    setPdf(null);
    // The same two checks the server makes, so the person is told at once (the server's are the real ones).
    if (file.type !== "application/pdf") return setNotice("notPdf");
    if (file.size > pdfMaxBytes) return setNotice("tooBig");
    setNotice("none");
    setPdf(file);
  };

  /** Sends the PDF to the person's own temporary folder, then asks the server to read it; the server deletes it. */
  const onFillPdf = async () => {
    if (busy.current || pdf === null || fillPdf === undefined) return;
    if (typeof uploadFolder !== "string" || uploadFolder === "") return;
    busy.current = true;
    setWorking(true);
    setNotice("none");
    const storage = uploadStorage ?? createAiUploadStorage();
    const path = newAiUploadPath(uploadFolder);
    try {
      if (!(await storage.upload(path, pdf))) {
        trackAnalyticsEvent("builder_ai_fill", { result: "upload_failed", source: "pdf" });
        setNotice("uploadFailed");
        return;
      }
      const result = await fillPdf({ path });
      if (!result.ok) {
        // The server never started: the file is still there, so take it away at once.
        await storage.remove(path);
        trackAnalyticsEvent("builder_ai_fill", { result: result.code, source: "pdf" });
        setNotice(result.code === "RATE_LIMITED" ? "limit" : "failed");
        return;
      }
      trackAnalyticsEvent("builder_ai_fill", {
        result: result.data.status,
        boxes: result.data.marks.length,
        source: "pdf",
      });
      if (result.data.status === "filled") open(result.data.values, result.data.marks);
      else if (result.data.status === "nothing") setNotice("unavailable");
      else setNotice(result.data.status === "too_long" ? "tooLong" : "failed");
    } catch {
      await storage.remove(path);
      setNotice("failed");
    } finally {
      busy.current = false;
      setWorking(false);
    }
  };

  const open = (values: Partial<ProjectFieldValues>, marks: ProjectFieldName[]) =>
    setOpened({ values, marks });

  const onFill = async () => {
    if (busy.current) return;
    busy.current = true;
    setWorking(true);
    setNotice("none");
    try {
      const result = await fill({ text });
      if (!result.ok) {
        trackAnalyticsEvent("builder_ai_fill", { result: result.code });
        setNotice(result.code === "RATE_LIMITED" ? "limit" : "failed");
        return;
      }
      trackAnalyticsEvent("builder_ai_fill", {
        result: result.data.status,
        boxes: result.data.marks.length,
      });
      if (result.data.status === "filled") open(result.data.values, result.data.marks);
      else setNotice(result.data.status === "nothing" ? "unavailable" : "failed");
    } catch {
      setNotice("failed");
    } finally {
      busy.current = false;
      setWorking(false);
    }
  };

  const notices = (
    <>
      {notice === "unavailable" ? (
        <Alert tone="info" title={words("none.title")}>
          {words("none.text")}
        </Alert>
      ) : null}
      {notice === "failed" ? (
        <Alert tone="warning" title={words("failed.title")}>
          {words("failed.text")}
        </Alert>
      ) : null}
      {notice === "limit" ? (
        <Alert tone="warning" title={words("limit.title")}>
          {words("limit.text", { count: perDay })}
        </Alert>
      ) : null}
      {notice === "notPdf" ? (
        <Alert tone="warning" title={words("upload.notPdf")}>
          {words("upload.notPdfText")}
        </Alert>
      ) : null}
      {notice === "tooBig" ? (
        <Alert tone="warning" title={words("upload.tooBig", { size: megabytes })}>
          {words("upload.tooBigText")}
        </Alert>
      ) : null}
      {notice === "tooLong" ? (
        <Alert tone="warning" title={words("upload.tooLong", { pages: pdfMaxPages })}>
          {words("upload.tooLongText")}
        </Alert>
      ) : null}
      {notice === "uploadFailed" ? (
        <Alert tone="warning" title={words("upload.uploadFailed")}>
          {words("upload.uploadFailedText")}
        </Alert>
      ) : null}
    </>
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
              onClick={() => void onFill()}
              loading={working}
              disabled={!readyToPaste}
            >
              {working ? words("paste.working") : words("paste.button")}
            </Button>
          ) : (
            <Button
              variant="primary"
              onClick={() => void onFillPdf()}
              loading={working}
              disabled={pdf === null}
            >
              {working ? words("upload.working") : words("upload.button")}
            </Button>
          )}
        </div>
      </ProjectStepFrame>
    </div>
  );
}
