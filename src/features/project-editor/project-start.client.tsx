"use client";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { ChoiceCards } from "@/components/domain/choice-cards";
import type { ProjectFieldName, ProjectFieldValues } from "@/components/domain/project-fields";
import { ProjectStepFrame } from "@/components/domain/project-step-frame";
import { Alert } from "@/components/patterns/alert";
import { FormField } from "@/components/patterns/form-field";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { trackAnalyticsEvent } from "@/features/analytics";
import type { ActionResult } from "@/types/action";
import type { FillDone } from "./ai-fill-schema";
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
};

type Choice = "steps" | "paste";
type Notice = "none" | "failed" | "limit" | "unavailable";

/**
 * The start screen of a new project (builder posting plan, PR 7, ADR-257): fill the steps by hand, or paste the details
 * and let the AI fill them. It exists only while `FLAG_BUILDER_AI` is on (the page decides); off, the wizard opens at
 * once as before. The AI never saves or sends anything: it opens the wizard with boxes filled and marked "Check this".
 */
export function ProjectStart({ wizard, fill, textMin, textMax, perDay }: ProjectStartProps) {
  const words = useTranslations("builderPortal.postProject.ai.start");
  const [choice, setChoice] = useState<Choice>("steps");
  const [text, setText] = useState("");
  const [working, setWorking] = useState(false);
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
            setNotice("none");
          }}
          disabled={working}
          options={[
            { value: "steps", label: words("steps.title"), hint: words("steps.text") },
            { value: "paste", label: words("paste.title"), hint: words("paste.text") },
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
          </div>
        ) : null}
        <div className="flex">
          {choice === "steps" ? (
            <Button variant="primary" onClick={() => open({}, [])}>
              {words("continue")}
            </Button>
          ) : (
            <Button
              variant="primary"
              onClick={() => void onFill()}
              loading={working}
              disabled={!readyToPaste}
            >
              {working ? words("paste.working") : words("paste.button")}
            </Button>
          )}
        </div>
      </ProjectStepFrame>
    </div>
  );
}
