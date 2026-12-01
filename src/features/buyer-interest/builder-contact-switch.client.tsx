"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { ContactSettingCard } from "@/components/domain/contact-setting-card";
import { notify } from "@/lib/notify";
import { setBuilderContactAction } from "./actions";

/**
 * The customer's "Let builders and agents contact me" (ADR-226): it changes at once, and goes back with an error
 * message if the change could not be saved. The database keeps when it changed and writes the audit entry.
 */
export function BuilderContactSwitch({ initial }: { initial: boolean }) {
  const translate = useTranslations("buyerInterest.settings");
  const errors = useTranslations("errors");
  const [checked, setChecked] = useState(initial);
  const [pending, startTransition] = useTransition();
  return (
    <ContactSettingCard
      label={translate("contactLabel")}
      hint={translate("contactHint")}
      checked={checked}
      pending={pending}
      onCheckedChange={(next) => {
        setChecked(next);
        startTransition(async () => {
          try {
            const result = await setBuilderContactAction({ on: next });
            if (result.ok) {
              setChecked(result.data.on);
              return;
            }
            setChecked(!next);
            notify.error(errors(result.code));
          } catch {
            setChecked(!next);
            notify.error(errors("INTERNAL"));
          }
        });
      }}
    />
  );
}
