"use client";

import { useTranslations } from "next-intl";
import { Sheet, SheetContent } from "@/components/patterns/sheet";
import { InlinePhoneSignIn } from "./inline-phone-sign-in.client";

type SignInDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The site key of the human check the number step uses, as on `/auth`. */
  siteKey: string | undefined;
  /** Already translated: what the visitor is signing in for. */
  title: string;
  body: string;
};

/**
 * The phone sign-in in a modal over the page the visitor is on: the same number step and code step as `/auth`
 * (the inline flow of the login wall, ADR-171), with no navigation. Once the code is right the page refreshes in
 * place and draws what the visitor came for. The page that opens it owns whether it is open.
 */
export function SignInDialog({ open, onOpenChange, siteKey, title, body }: SignInDialogProps) {
  const common = useTranslations("common");
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="center" title={title} description={body} closeLabel={common("close")}>
        <InlinePhoneSignIn siteKey={siteKey} />
      </SheetContent>
    </Sheet>
  );
}
