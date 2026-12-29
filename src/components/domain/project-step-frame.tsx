/**
 * ProjectStepFrame: the heading and the short line above the boxes of one step of the builder's project flow.
 * Purpose: every step (type, place, price, status, media, review, admin) opens the same way (builder posting plan
 *   section 3, ADR-254). Owner: design system. It holds no state: the page passes the words, already translated.
 *   It also names the props every step takes in common (`ProjectStepBaseProps`), so the steps and the long form read
 *   the same values and errors.
 * Props: title, intro (a line under it, optional), as (heading level, "h2" by default), children (the step's boxes),
 *   className.
 * Responsive: one column; the boxes inside choose their own columns.
 * Accessibility: the title is a heading of the level the page asks for.
 * States: with and without an intro. Dependencies: Heading, Text, cn.
 * Tests: project-steps.test.tsx; Design Lab "Builder" (builder posting plan, PR 4).
 * UX reference: builder-project-form screen (the long form's section heads).
 */
import type { ReactNode } from "react";
import type { ProjectFieldsProps } from "@/components/domain/project-fields";
import { Heading } from "@/components/ui/heading";
import { Text } from "@/components/ui/text";
import { cn } from "@/lib/cn";

/** What every step reads: the values, the problems by box, how a box changes, and whether saving is on. */
type ProjectStepBaseProps = Pick<ProjectFieldsProps, "values" | "errors" | "onChange" | "disabled">;

type ProjectStepFrameProps = {
  title: string;
  intro?: string;
  as?: "h2" | "h3";
  children: ReactNode;
  className?: string;
};

function ProjectStepFrame({ title, intro, as = "h2", children, className }: ProjectStepFrameProps) {
  return (
    <div data-slot="project-step" className={cn("flex flex-col gap-6", className)}>
      <div className="flex flex-col gap-1">
        <Heading as={as} size="3">
          {title}
        </Heading>
        {intro ? <Text tone="muted">{intro}</Text> : null}
      </div>
      {children}
    </div>
  );
}

export { ProjectStepFrame };
export type { ProjectStepBaseProps, ProjectStepFrameProps };
