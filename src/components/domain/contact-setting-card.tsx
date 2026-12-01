/**
 * ContactSettingCard: one setting the customer turns on or off at once, with its label and a hint under it.
 * Purpose: the dashboard's Settings tab, "Let builders and agents contact me" (ADR-226). Owner: buyer interest.
 * Props: label and hint (already-translated), checked, pending (the change is being saved: the switch waits),
 *   onCheckedChange.
 * Responsive: the full width of the tab; the hint wraps under the label.
 * Accessibility: the label names the switch (role switch, Space toggles); the hint describes it (aria-describedby).
 * States: off, on, saving.
 * Dependencies: Switch, Label, Text. Tests: interest-notice.test.tsx; Design Lab "Feedback" (buyer interest).
 * UX reference: none drawn; the words are the owner's approved plan of 30 Nov 2026 (ADR-226).
 */
import { useId } from "react";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Text } from "@/components/ui/text";

type ContactSettingCardProps = {
  label: string;
  hint: string;
  checked: boolean;
  pending?: boolean;
  onCheckedChange?: (checked: boolean) => void;
};

function ContactSettingCard({
  label,
  hint,
  checked,
  pending = false,
  onCheckedChange,
}: ContactSettingCardProps) {
  const switchId = useId();
  const hintId = useId();
  return (
    <section
      data-slot="contact-setting-card"
      className="flex items-start gap-4 rounded-xl border border-line bg-surface p-4 md:p-5"
    >
      <Switch
        id={switchId}
        checked={checked}
        disabled={pending}
        aria-describedby={hintId}
        onCheckedChange={onCheckedChange}
        className="mt-1"
      />
      <div className="flex min-w-0 flex-col gap-1">
        <Label htmlFor={switchId}>{label}</Label>
        <Text id={hintId} variant="caption" tone="muted">
          {hint}
        </Text>
      </div>
    </section>
  );
}

export { ContactSettingCard };
