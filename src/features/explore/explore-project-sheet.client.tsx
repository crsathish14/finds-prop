"use client";

import { ChevronUp } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, type PointerEvent, type ReactNode } from "react";
import { Sheet, SheetContent } from "@/components/patterns/sheet";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";

/**
 * The project strip of Explore in 3D (ADR-235, owner approved 4 Dec 2026 as the one exception to "no buttons over the
 * picture"): a slim strip at the bottom of the scene with the project's name, area and "From … · BHK · possession",
 * and Enquire. A tap on the strip, or pulling it up, opens a sheet with the full details (the project page's own
 * sections); Enquire opens the sheet at the enquiry card. The details come from the server; the stage owns whether
 * the sheet is open, because the focused project's tag has an Enquire too.
 */

type ExploreProjectSheetProps = {
  name: string;
  locality: string;
  facts: string;
  details: ReactNode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Opens the sheet; at the enquiry card when `atEnquiry`. */
  onShow: (atEnquiry: boolean) => void;
};

/** A pull up of more than this many pixels on the strip opens the sheet. */
const PULL = 24;

export function ExploreProjectSheet({
  name,
  locality,
  facts,
  details,
  open,
  onOpenChange,
  onShow: show,
}: ExploreProjectSheetProps) {
  const translate = useTranslations("explore3d");
  const pressed = useRef<number | null>(null);

  const down = (event: PointerEvent<HTMLDivElement>) => {
    pressed.current = event.clientY;
  };
  const up = (event: PointerEvent<HTMLDivElement>) => {
    if (pressed.current !== null && pressed.current - event.clientY > PULL) show(false);
    pressed.current = null;
  };

  return (
    <>
      <div
        data-slot="explore-project-strip"
        onPointerDown={down}
        onPointerUp={up}
        className="absolute inset-x-3 bottom-3 z-sticky flex items-center gap-3 rounded-lg border border-line bg-surface p-3 shadow-float md:inset-x-auto md:right-4 md:bottom-4 md:w-md"
      >
        <Button
          variant="ghost"
          onClick={() => show(false)}
          aria-label={translate("strip.details", { name })}
          className="h-auto min-w-0 flex-1 flex-col items-start gap-1 px-2 py-1 text-left"
        >
          <span className="flex w-full items-center gap-2 text-title-sm text-ink">
            <span className="truncate">{name}</span>
            <Icon icon={ChevronUp} size="sm" />
          </span>
          <span className="w-full truncate text-caption text-muted">
            {[locality, facts].filter(Boolean).join(" · ")}
          </span>
        </Button>
        <Button variant="accent" size="sm" onClick={() => show(true)}>
          {translate("tag.enquire")}
        </Button>
      </div>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent title={name} closeLabel={translate("signIn.close")}>
          <div data-slot="explore-project-details">{details}</div>
        </SheetContent>
      </Sheet>
    </>
  );
}
