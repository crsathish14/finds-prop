"use client";

import { useTranslations } from "next-intl";
import type { MouseEvent } from "react";
import { Button } from "@/components/ui/button";
import { Link } from "@/components/ui/link";

/**
 * The copper button of a signed-in visitor's phone bar: it leads to the enquiry card (`#enquiry`) lower on the page.
 * It scrolls there itself on every press: once the address already ends in `#enquiry`, following the link again moves
 * nothing, so a second press after scrolling back up did nothing.
 */
export function ProjectMobileEnquire() {
  const translate = useTranslations("projects.page");

  function show(event: MouseEvent<HTMLAnchorElement>) {
    const card = document.getElementById("enquiry");
    if (card === null) return;
    event.preventDefault();
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    card.scrollIntoView({ behavior: reduced ? "auto" : "smooth" });
  }

  return (
    <Button asChild variant="accent" className="min-w-0 flex-1">
      <Link href="#enquiry" className="text-on-cta no-underline hover:text-on-cta" onClick={show}>
        {translate("bar.enquire")}
      </Link>
    </Button>
  );
}
