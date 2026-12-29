/**
 * ProjectStepReview: step 6 of the builder's project flow, "Review and send".
 * Purpose: a plain summary of the answers (each with Edit), a list of what still needs fixing with a "Fix this" button
 *   that goes to the step that holds the box, and the one warning about approval, said here once and not at the top of
 *   every form (builder posting plan section 3, ADR-254). Sending checks every box; the steps before check only their
 *   own. Owner: design system. It holds no state: the page passes the rows, the problems and what each button does,
 *   already translated.
 * Props: rows (ReviewList rows: { id, label, value, editText, editFor, onEdit }), problems ({ id, label, message,
 *   fixText, fixFor, onFix }[]; empty when everything is ready), words ({ title, intro, readyTitle, readyText,
 *   problemsTitle, problemsText, nextTitle, next }), className. `fixFor` names the box for a screen reader ("Fix this
 *   RERA number"), because several buttons share a page.
 * Responsive: the summary as ReviewList; each problem is the box and its message above the button on phones and beside
 *   it from 768 px.
 * Accessibility: the problems sit in a danger alert (read at once when it appears), as a list; each button's visible
 *   word is followed by hidden text naming the box; "What happens next" is a heading.
 * States: ready (a success note, no problems), with problems, a very long answer (wraps), an empty answer (a dash).
 * Dependencies: ProjectStepFrame, ReviewList, NextSteps, Alert, Button, VisuallyHidden.
 * Tests: project-steps.test.tsx; Design Lab "Builder" (builder posting plan, PR 4).
 * UX reference: post-property screen, step 5 (review-list, next-box), as the seller wizard's last step.
 */
import { NextSteps } from "@/components/domain/next-steps";
import { ProjectStepFrame } from "@/components/domain/project-step-frame";
import { ReviewList, type ReviewRow } from "@/components/domain/review-list";
import { Alert } from "@/components/patterns/alert";
import { Button } from "@/components/ui/button";
import { VisuallyHidden } from "@/components/ui/visually-hidden";
import { cn } from "@/lib/cn";

type ProjectProblem = {
  id: string;
  /** The box, such as "RERA number". */
  label: string;
  message: string;
  fixText: string;
  fixFor: string;
  onFix: () => void;
};

type ProjectStepReviewProps = {
  rows: ReviewRow[];
  problems: ProjectProblem[];
  words: {
    title: string;
    intro: string;
    readyTitle: string;
    readyText: string;
    problemsTitle: string;
    problemsText: string;
    nextTitle: string;
    next: string;
  };
  className?: string;
};

function ProjectStepReview({ rows, problems, words, className }: ProjectStepReviewProps) {
  return (
    <ProjectStepFrame title={words.title} intro={words.intro} className={cn(className)}>
      {problems.length > 0 ? (
        <Alert tone="danger" title={words.problemsTitle}>
          <p>{words.problemsText}</p>
          <ul className="mt-3 flex flex-col gap-3">
            {problems.map((problem) => (
              <li
                key={problem.id}
                className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between md:gap-4"
              >
                <span className="min-w-0 break-words">
                  <span className="font-semibold">{problem.label}</span>
                  {": "}
                  {problem.message}
                </span>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="shrink-0 self-start"
                  onClick={problem.onFix}
                >
                  {problem.fixText} <VisuallyHidden>{problem.fixFor}</VisuallyHidden>
                </Button>
              </li>
            ))}
          </ul>
        </Alert>
      ) : (
        <Alert tone="success" title={words.readyTitle}>
          {words.readyText}
        </Alert>
      )}
      <ReviewList rows={rows} />
      <NextSteps title={words.nextTitle}>{words.next}</NextSteps>
    </ProjectStepFrame>
  );
}

export { ProjectStepReview };
export type { ProjectProblem, ProjectStepReviewProps };
