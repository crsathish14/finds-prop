"use client";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import type { ProjectFieldName, ProjectFieldValues } from "@/components/domain/project-fields";
import { Alert } from "@/components/patterns/alert";
import { trackAnalyticsEvent } from "@/features/analytics";
import type { ActionResult } from "@/types/action";
import { newAiUploadPath } from "./ai-fill-pdf";
import type { FillDone } from "./ai-fill-schema";
import { createAiUploadStorage, type AiUploadStorage } from "./ai-upload-storage";

/**
 * What the paste and brochure fill-ins need from the page: the two server actions (builder or admin versions), the
 * person's own temporary folder, and the limits the page's own words quote. Used by the start screen of a new project
 * and by the "Fill from text or brochure" panel of a draft (builder posting plan, section 4).
 */
export type AiFillConfig = {
  /** The server action that reads pasted text. */
  fill: (input: { text: string }) => Promise<ActionResult<FillDone>>;
  textMin: number;
  textMax: number;
  perDay: number;
  /** The brochure option (ADR-258): the action, the person's own folder and the limits. Without them it is not shown. */
  fillPdf?: ((input: { path: string }) => Promise<ActionResult<FillDone>>) | undefined;
  uploadFolder?: string | null | undefined;
  pdfMaxBytes?: number | undefined;
  pdfMaxPages?: number | undefined;
  /** Only for a test: the temporary upload. The real one is made on first use. */
  uploadStorage?: AiUploadStorage | undefined;
};

export type FillNotice =
  "none" | "failed" | "limit" | "unavailable" | "notPdf" | "tooBig" | "tooLong" | "uploadFailed";

export const PDF_MAX_BYTES_DEFAULT = 10 * 1024 * 1024;
export const PDF_MAX_PAGES_DEFAULT = 30;

/** True when the brochure option can be offered: the action and the person's own folder are both there. */
export function canUploadBrochure(config: AiFillConfig): boolean {
  return (
    config.fillPdf !== undefined &&
    typeof config.uploadFolder === "string" &&
    config.uploadFolder !== ""
  );
}

/**
 * Runs the paste and brochure fill-ins one at a time and keeps the notice about the last one. The server never saves
 * anything: a good answer is handed to `onFilled`, which decides what to do with the boxes (open the steps, or merge
 * them into a draft). Analytics carry names and counts only.
 */
export function useAiFill(
  config: AiFillConfig,
  onFilled: (values: Partial<ProjectFieldValues>, marks: ProjectFieldName[]) => void,
) {
  const [working, setWorking] = useState(false);
  const [notice, setNotice] = useState<FillNotice>("none");
  // One call at a time, even before the screen has redrawn: a double press is one paid call.
  const busy = useRef(false);
  const pdfMaxBytes = config.pdfMaxBytes ?? PDF_MAX_BYTES_DEFAULT;

  /** The same two checks the server makes, so the person is told at once (the server's are the real ones). */
  const acceptPdf = (file: File): boolean => {
    if (file.type !== "application/pdf") {
      setNotice("notPdf");
      return false;
    }
    if (file.size > pdfMaxBytes) {
      setNotice("tooBig");
      return false;
    }
    setNotice("none");
    return true;
  };

  const fillText = async (text: string) => {
    if (busy.current) return;
    busy.current = true;
    setWorking(true);
    setNotice("none");
    try {
      const result = await config.fill({ text });
      if (!result.ok) {
        trackAnalyticsEvent("builder_ai_fill", { result: result.code });
        setNotice(result.code === "RATE_LIMITED" ? "limit" : "failed");
        return;
      }
      trackAnalyticsEvent("builder_ai_fill", {
        result: result.data.status,
        boxes: result.data.marks.length,
      });
      if (result.data.status === "filled") onFilled(result.data.values, result.data.marks);
      else setNotice(result.data.status === "nothing" ? "unavailable" : "failed");
    } catch {
      setNotice("failed");
    } finally {
      busy.current = false;
      setWorking(false);
    }
  };

  /** Sends the PDF to the person's own temporary folder, then asks the server to read it; the server deletes it. */
  const fillBrochure = async (pdf: File) => {
    const { fillPdf, uploadFolder } = config;
    if (busy.current || fillPdf === undefined) return;
    if (typeof uploadFolder !== "string" || uploadFolder === "") return;
    busy.current = true;
    setWorking(true);
    setNotice("none");
    const storage = config.uploadStorage ?? createAiUploadStorage();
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
      if (result.data.status === "filled") onFilled(result.data.values, result.data.marks);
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

  return { working, notice, setNotice, acceptPdf, fillText, fillBrochure };
}

/** The alert for the last fill-in's notice, if there is one. */
export function FillNotices({
  notice,
  perDay,
  pdfMaxBytes = PDF_MAX_BYTES_DEFAULT,
  pdfMaxPages = PDF_MAX_PAGES_DEFAULT,
}: {
  notice: FillNotice;
  perDay: number;
  pdfMaxBytes?: number | undefined;
  pdfMaxPages?: number | undefined;
}) {
  const words = useTranslations("builderPortal.postProject.ai.start");
  const megabytes = Math.round(pdfMaxBytes / (1024 * 1024));
  return (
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
}
