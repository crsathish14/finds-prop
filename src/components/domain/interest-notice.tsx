/**
 * InterestNotice: the short card that slides in at the top and asks a customer whether the builder (or the owner)
 *   of a home they keep coming back to may call them, then thanks them (ADR-226).
 * Purpose: the customer's own yes for one home. Owner: buyer interest.
 * Props: question (already-translated, names the home), callBackLabel, notNowLabel, closeLabel (already-translated),
 *   thanks (already-translated; when set the card shows the thank-you instead of the question), pending (the answer
 *   is being sent: the buttons wait), onCallBack, onNotNow, onClose, onPause and onResume (the host's timer stops
 *   while the pointer is on the card or focus is inside it), countdown (optional: { ms, running }: a line along the
 *   bottom that shrinks to nothing over ms while running, and stands full while the host's timer is stopped),
 *   placement ("fixed" at the top of the page, default, or "inline" for the Design Lab).
 * Responsive: the width of the page up to 560 px, centred, 16 px from the edges and the top; the buttons wrap under
 *   the question on narrow screens.
 * Accessibility: a labelled region read politely when it appears (aria-live), never taking focus; real buttons;
 *   Escape inside it closes it like the close button; the host pauses its timer while it is hovered or focused, so
 *   nobody is rushed (WCAG 2.2.1). The countdown line is decorative (aria-hidden) and is not drawn for visitors who
 *   ask for reduced motion.
 * States: question, sending, thank-you; the countdown running or stopped.
 * Dependencies: Button, IconButton, Icon, Text, cn. Tests: interest-notice.test.tsx; Design Lab "Feedback".
 * UX reference: none drawn; the words and rules are the owner's approved plan of 30 Nov 2026 (ADR-226).
 */
import { PhoneCall, X } from "lucide-react";
import { useId, type CSSProperties, type KeyboardEvent } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { IconButton } from "@/components/ui/icon-button";
import { Text } from "@/components/ui/text";
import { cn } from "@/lib/cn";

type InterestNoticeProps = {
  question: string;
  callBackLabel: string;
  notNowLabel: string;
  closeLabel: string;
  thanks?: string | null;
  pending?: boolean;
  onCallBack?: () => void;
  onNotNow?: () => void;
  onClose?: () => void;
  onPause?: () => void;
  onResume?: () => void;
  countdown?: { ms: number; running: boolean } | null;
  placement?: "fixed" | "inline";
};

function InterestNotice({
  question,
  callBackLabel,
  notNowLabel,
  closeLabel,
  thanks = null,
  pending = false,
  onCallBack,
  onNotNow,
  onClose,
  onPause,
  onResume,
  countdown = null,
  placement = "fixed",
}: InterestNoticeProps) {
  const titleId = useId();
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === "Escape") onClose?.();
  };
  return (
    <section
      data-slot="interest-notice"
      aria-labelledby={titleId}
      aria-live="polite"
      onPointerEnter={onPause}
      onPointerLeave={onResume}
      onFocus={onPause}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) onResume?.();
      }}
      onKeyDown={onKeyDown}
      className={cn(
        placement === "fixed" && "fixed inset-x-4 top-4 z-toast mx-auto max-w-140",
        "relative flex items-start gap-3 overflow-hidden rounded-lg border border-line-strong bg-surface p-4 shadow-float",
        "motion-safe:animate-notice-in",
      )}
    >
      <span className="mt-1 inline-grid size-9 shrink-0 place-items-center rounded-pill bg-primary-tint text-primary">
        <Icon icon={PhoneCall} size="sm" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <Text id={titleId} className="font-medium">
          {thanks ?? question}
        </Text>
        {thanks === null ? (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={onCallBack} loading={pending} disabled={pending}>
              {callBackLabel}
            </Button>
            <Button size="sm" variant="ghost" onClick={onNotNow} disabled={pending}>
              {notNowLabel}
            </Button>
          </div>
        ) : null}
      </div>
      <IconButton aria-label={closeLabel} onClick={onClose} className="-mt-2 -mr-2">
        <Icon icon={X} />
      </IconButton>
      {countdown === null ? null : (
        <span
          // A new element each time it starts, so the line always shrinks from full.
          key={countdown.running ? `run-${countdown.ms}` : "stopped"}
          data-slot="notice-countdown"
          data-running={countdown.running}
          aria-hidden="true"
          style={{ "--notice-countdown": `${countdown.ms}ms` } as CSSProperties}
          className={cn(
            "absolute inset-x-0 bottom-0 h-1 bg-primary motion-reduce:hidden",
            countdown.running && "animate-notice-countdown",
          )}
        />
      )}
    </section>
  );
}

export { InterestNotice };
export type { InterestNoticeProps };
