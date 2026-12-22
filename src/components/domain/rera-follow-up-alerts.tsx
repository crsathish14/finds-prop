/**
 * ReraFollowUpAlerts: the admin's two RERA lists on the Projects page (ADR-253).
 * Purpose: "RERA number added, please check" (a builder added the number to a live project: mark it checked, or send the
 *   project back to Pending) and "RERA applied, number missing" (projects whose number is still awaited, to chase).
 *   Owner: design system. It holds no state: the connected list in `features/project-moderation` keeps which answer is
 *   being sent and passes the words, already translated. A list with no rows is not drawn.
 * Props: toCheck and waiting (rows: { id, name, href, builder, number?, date? }, where `builder`, `number` and `date` are
 *   whole translated lines such as "Builder: Kadal Homes"), busy (the row and answer being sent, "id:checked" or
 *   "id:send_back", or null), onAnswer (row id, "checked" | "send_back"), words ({ checkTitle, checkText, waitingTitle,
 *   waitingText, checked, sendBack }), className.
 * Responsive: each row is the project's lines and the two buttons side by side, wrapping under each other on phones.
 * Accessibility: each list is a status alert with its own icon (a warning for the check list, information for the
 *   waiting list); the project name is a link; the answer being sent shows a loading button and the other is off.
 * States: both lists, only the check list, only the waiting list, neither (nothing drawn), an answer being sent, a very
 *   long project or builder name (wraps).
 * Dependencies: Alert, Button, Link, cn.
 * Tests: project-steps.test.tsx; Design Lab "Builder admin" (builder posting plan, PR 4).
 * UX reference: admin-projects screen (above the table), drawn as the alerts of the design system.
 */
import { Alert } from "@/components/patterns/alert";
import { Button } from "@/components/ui/button";
import { Link } from "@/components/ui/link";
import { cn } from "@/lib/cn";

type ReraFollowUpRow = {
  id: string;
  name: string;
  href: string;
  builder: string;
  number?: string;
  date?: string;
};

type ReraAnswer = "checked" | "send_back";

type ReraFollowUpAlertsProps = {
  toCheck: ReraFollowUpRow[];
  waiting: ReraFollowUpRow[];
  busy: string | null;
  onAnswer: (id: string, answer: ReraAnswer) => void;
  words: {
    checkTitle: string;
    checkText: string;
    waitingTitle: string;
    waitingText: string;
    checked: string;
    sendBack: string;
  };
  className?: string;
};

function About({ row }: { row: ReraFollowUpRow }) {
  return (
    <div className="flex min-w-0 flex-col break-words">
      <Link href={row.href}>{row.name}</Link>
      <span className="text-small text-muted">{row.builder}</span>
      {row.number ? <span className="text-small">{row.number}</span> : null}
      {row.date ? <span className="text-small text-muted">{row.date}</span> : null}
    </div>
  );
}

function ReraFollowUpAlerts({
  toCheck,
  waiting,
  busy,
  onAnswer,
  words,
  className,
}: ReraFollowUpAlertsProps) {
  if (toCheck.length === 0 && waiting.length === 0) return null;
  return (
    <div data-slot="rera-follow-up-alerts" className={cn("flex flex-col gap-4", className)}>
      {toCheck.length === 0 ? null : (
        <Alert tone="warning" title={words.checkTitle}>
          <p>{words.checkText}</p>
          <ul className="mt-3 flex flex-col gap-3">
            {toCheck.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center justify-between gap-3">
                <About row={row} />
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={busy === `${row.id}:checked`}
                    onClick={() => onAnswer(row.id, "checked")}
                  >
                    {words.checked}
                  </Button>
                  <Button
                    variant="danger-outline"
                    size="sm"
                    loading={busy === `${row.id}:send_back`}
                    onClick={() => onAnswer(row.id, "send_back")}
                  >
                    {words.sendBack}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </Alert>
      )}
      {waiting.length === 0 ? null : (
        <Alert tone="info" title={words.waitingTitle}>
          <p>{words.waitingText}</p>
          <ul className="mt-3 flex flex-col gap-3">
            {waiting.map((row) => (
              <li key={row.id}>
                <About row={row} />
              </li>
            ))}
          </ul>
        </Alert>
      )}
    </div>
  );
}

export { ReraFollowUpAlerts };
export type { ReraAnswer, ReraFollowUpAlertsProps, ReraFollowUpRow };
