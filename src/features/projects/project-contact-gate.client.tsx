"use client";

import { Download, MessageCircle, Phone } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { SignInDialog } from "@/features/auth";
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
  /** The site key of the human check the number step uses (read by the page from the public environment). */
  siteKey: string | undefined;
};

function useGate(siteKey: string | undefined) {
  const translate = useTranslations("projects.page.contactGate");
  const [wanted, setWanted] = useState<Wanted | null>(null);
  const dialog = (
    <SignInDialog
      open={wanted !== null}
      onOpenChange={(open) => {
        if (!open) setWanted(null);
      }}
      siteKey={siteKey}
      title={translate("title")}
      body={translate(wanted === "brochure" ? "brochureBody" : "contactBody")}
    />
  );
  return { ask: setWanted, dialog };
}

/**
 * Call, WhatsApp and Brochure for a visitor who is not signed in with a phone: the same buttons, but each opens the
 * phone sign-in in a modal, and nothing here holds the number or the brochure address (they are not in the page).
 * Once the code is right the page refreshes in place and the slot gives the real links.
 */
export function ProjectContactGate({ hasCall, hasWhatsapp, hasBrochure, siteKey }: GateProps) {
  const translate = useTranslations("projects.page");
  const { ask, dialog } = useGate(siteKey);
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
  siteKey,
  children,
  className,
}: Pick<GateProps, "hasCall" | "hasWhatsapp" | "siteKey"> & {
  /** The copper "Enquire" button, drawn by the page. */
  children: ReactNode;
  className?: string;
}) {
  const translate = useTranslations("projects.page");
  const { ask, dialog } = useGate(siteKey);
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
