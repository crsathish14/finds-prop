/**
 * ProjectEditingBanner: the line at the top of the flow when an admin works on a builder's project, "You are editing
 *   for {builder}".
 * Purpose: so an admin never forgets whose project this is, and the builder is told that the team can continue the
 *   same draft (builder posting plan section 5, ADR-254). Owner: design system. It holds no state: the page passes the
 *   words, already translated, with the builder's name in them.
 * Props: title (the sentence, such as "You are editing for Kadal Homes"), children (a short line under it, such as who
 *   sees the changes), className.
 * Responsive: as wide as the page; the text wraps.
 * Accessibility: a warning alert with its own icon, read politely (a status); the builder's name is part of the title
 *   so a screen reader hears it first.
 * States: with and without the line under the title; a very long builder name wraps.
 * Dependencies: Alert, cn.
 * Tests: project-steps.test.tsx; Design Lab "Builder admin" (builder posting plan, PR 4).
 * UX reference: admin-project-form screen (the page head), drawn as the warning alert of the design system.
 */
import type { ReactNode } from "react";
import { Alert } from "@/components/patterns/alert";
import { cn } from "@/lib/cn";

type ProjectEditingBannerProps = { title: string; children?: ReactNode; className?: string };

function ProjectEditingBanner({ title, children, className }: ProjectEditingBannerProps) {
  return (
    <Alert tone="warning" title={title} className={cn("break-words", className)}>
      {children}
    </Alert>
  );
}

export { ProjectEditingBanner };
export type { ProjectEditingBannerProps };
