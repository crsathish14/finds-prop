"use client";

import { Download, MessageCircle, Phone } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { Sheet, SheetContent } from "@/components/patterns/sheet";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { IconButton } from "@/components/ui/icon-button";
import { cn } from "@/lib/cn";

type Wanted = "contact" | "brochure";

type GateProps = {
  /** Which buttons the project would have for a signed-in visitor (only whether, never the number or the address). */
  hasCall: boolean;
  hasWhatsapp: boolean;
  hasBrochure: boolean;
  /**
   * The phone sign-in the modal holds (`InlinePhoneSignIn`), drawn by the server side: this file is a client island and
   * must not import the auth feature, whose index reaches server-only code.
   */
  children: ReactNode;
};

function useGate(signIn: ReactNode) {
  const translate = useTranslations("projects.page.contactGate");
  const common = useTranslations("common");
  const [wanted, setWanted] = useState<Wanted | null>(null);
  const dialog = (
    <Sheet
      open={wanted !== null}
      onOpenChange={(open) => {
        if (!open) setWanted(null);
      }}
    >
      <SheetContent
        side="center"
        title={translate("title")}
        description={translate(wanted === "brochure" ? "brochureBody" : "contactBody")}
        closeLabel={common("close")}
      >
        {signIn}
      </SheetContent>
    </Sheet>
  );
  return { ask: setWanted, dialog };
}

/**
 * Call, WhatsApp and Brochure for a visitor who is not signed in with a phone: the same buttons, but each opens the
 * phone sign-in in a modal, and nothing here holds the number or the brochure address (they are not in the page).
 * Once the code is right the page refreshes in place and the slot gives the real links.
 */
export function ProjectContactGate({ hasCall, hasWhatsapp, hasBrochure, children }: GateProps) {
  const translate = useTranslations("projects.page");
  const { ask, dialog } = useGate(children);
  if (!hasCall && !hasBrochure) return null;
  return (
    <div className="flex flex-wrap gap-3" data-slot="project-contact-gate">
      {hasCall ? (
        <Button
          type="button"
          variant="primary"
          iconStart={<Icon icon={Phone} size="sm" />}
          onClick={() => ask("contact")}
        >
          {translate("actions.call")}
        </Button>
      ) : null}
      {hasWhatsapp ? (
        <Button
          type="button"
          variant="secondary"
          iconStart={<Icon icon={MessageCircle} size="sm" />}
          onClick={() => ask("contact")}
        >
          {translate("actions.whatsapp")}
        </Button>
      ) : null}
      {hasBrochure ? (
        <Button
          type="button"
          variant="secondary"
          iconStart={<Icon icon={Download} size="sm" />}
          onClick={() => ask("brochure")}
        >
          {translate("actions.brochure")}
        </Button>
      ) : null}
      {dialog}
    </div>
  );
}

/** The phone's bar with Call and WhatsApp as round buttons that open the sign-in, for a guest (see `ProjectMobileBar`). */
export function ProjectMobileBarGate({
  hasCall,
  hasWhatsapp,
  signIn,
  children,
  className,
}: Pick<GateProps, "hasCall" | "hasWhatsapp"> & {
  /** The phone sign-in the modal holds (see `GateProps.children`). */
  signIn: ReactNode;
  /** The copper "Enquire" button, drawn by the page. */
  children: ReactNode;
  className?: string;
}) {
  const translate = useTranslations("projects.page");
  const { ask, dialog } = useGate(signIn);
  return (
    <div
      data-slot="project-mobile-bar"
      className={cn(
        "fixed inset-x-0 bottom-0 z-sticky border-t border-line-strong bg-surface shadow-float lg:hidden",
        className,
      )}
    >
      <div className="flex items-center gap-3 px-gutter py-3">
        {hasCall ? (
          <IconButton
            type="button"
            aria-label={translate("actions.call")}
            onClick={() => ask("contact")}
          >
            <Icon icon={Phone} />
          </IconButton>
        ) : null}
        {hasWhatsapp ? (
          <IconButton
            type="button"
            aria-label={translate("actions.whatsapp")}
            onClick={() => ask("contact")}
          >
            <Icon icon={MessageCircle} />
          </IconButton>
        ) : null}
        {children}
      </div>
      <div aria-hidden="true" className="h-[env(safe-area-inset-bottom)]" />
      {dialog}
    </div>
  );
}
