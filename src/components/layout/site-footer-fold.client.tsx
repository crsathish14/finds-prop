"use client";

/**
 * Site footer folds: the two small client leaves of the footer, a block of text that folds to a few lines ("Read more")
 * and a list that folds to its first items ("See more").
 * Purpose: keep the footer short on phones while every word and link stays in the page's HTML for search engines;
 *   folding only hides with CSS. Owner: design system.
 * Props: FoldedText { text, readMoreLabel, readLessLabel, className }; FoldedList { items (nodes, one per list item),
 *   visibleCount, seeMoreLabel, seeLessLabel, listClassName, itemClassName }. The words come in already translated.
 * Responsive: the toggles are 44 px tall on every screen.
 * Accessibility: the toggle is the shared Button with aria-expanded; it is 44 px tall.
 * States: folded, open. A text under the fold length and a list within the visible count draw no button.
 * Dependencies: React, Button, cn. Tests: layout.test.tsx. UX reference: ds-navigation, footer (ADR-261).
 */
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";

/** An about text longer than this folds to three lines; a shorter one is always shown whole. */
const FOLD_TEXT_LENGTH = 140;

const TOGGLE_STYLES =
  "h-11 justify-start px-0 text-small font-semibold text-on-dark underline underline-offset-4 hover:bg-transparent hover:no-underline";

function FoldToggle({
  open,
  onToggle,
  openLabel,
  closedLabel,
}: {
  open: boolean;
  onToggle: () => void;
  openLabel: string;
  closedLabel: string;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      aria-expanded={open}
      onClick={onToggle}
      className={TOGGLE_STYLES}
    >
      {open ? openLabel : closedLabel}
    </Button>
  );
}

function FoldedText({
  text,
  readMoreLabel,
  readLessLabel,
  className,
}: {
  text: string;
  readMoreLabel: string;
  readLessLabel: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const foldable = text.length > FOLD_TEXT_LENGTH;
  return (
    <div>
      <p className={cn(className, foldable && !open && "line-clamp-3")}>{text}</p>
      {foldable ? (
        <FoldToggle
          open={open}
          onToggle={() => setOpen((value) => !value)}
          openLabel={readLessLabel}
          closedLabel={readMoreLabel}
        />
      ) : null}
    </div>
  );
}

function FoldedList({
  items,
  visibleCount,
  seeMoreLabel,
  seeLessLabel,
  listClassName,
  itemClassName,
}: {
  items: { key: string; node: ReactNode }[];
  visibleCount: number;
  seeMoreLabel: string;
  seeLessLabel: string;
  listClassName?: string;
  itemClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const foldable = items.length > visibleCount;
  return (
    <>
      <ul className={listClassName}>
        {items.map((item, index) => (
          <li
            key={item.key}
            className={cn(itemClassName, foldable && !open && index >= visibleCount && "hidden")}
          >
            {item.node}
          </li>
        ))}
      </ul>
      {foldable ? (
        <FoldToggle
          open={open}
          onToggle={() => setOpen((value) => !value)}
          openLabel={seeLessLabel}
          closedLabel={seeMoreLabel}
        />
      ) : null}
    </>
  );
}

export { FoldedList, FoldedText };
