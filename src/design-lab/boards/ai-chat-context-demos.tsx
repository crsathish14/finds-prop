"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { ChatComposer } from "@/components/domain/chat-composer.client";
import {
  ChatContextStrip,
  type ChatContextCompare,
  type ChatContextItem,
  type ChatContextProject,
} from "@/components/domain/chat-context-strip";
import { Specimen } from "../frame";
import { LONG_TITLE, RENT_PRIME, SALE_BUDGET, SALE_FEATURED } from "./domain-demos";

const WIDE = "w-full max-w-205";
const PICTURES = "/design-lab/listings";

const PROJECT: ChatContextProject = {
  href: "#project-1",
  name: "Kadal Vista",
  developerName: "Kadal Homes",
  priceRupees: 78_00_000,
  priceType: "basic",
  cover: { src: `${PICTURES}/home-b.svg`, alt: "Drawn placeholder: a block of flats" },
};

const COMPARE_THREE: ChatContextCompare = {
  href: "#compare",
  homes: [SALE_FEATURED, RENT_PRIME, SALE_BUDGET],
};

const COMPARE_TWO: ChatContextCompare = {
  href: "#compare",
  homes: [SALE_FEATURED, SALE_BUDGET],
};

/** Draws the keyboard focus ring on ✕ the way the browser does, so the picture shows it without a key press. */
const SHOW_REMOVE_FOCUS =
  "[&_[data-slot=chat-context-remove]]:outline-solid [&_[data-slot=chat-context-remove]]:outline-(length:--focus-w) [&_[data-slot=chat-context-remove]]:outline-offset-(--focus-offset) [&_[data-slot=chat-context-remove]]:outline-focus";

/** One strip above the message box, the way the chat page will stack them; ✕ takes the strip away here. */
function StripOverComposer({
  label,
  item,
  startValue,
  className,
}: {
  label: string;
  item: ChatContextItem;
  startValue: string;
  className?: string;
}) {
  const [shown, setShown] = useState(true);
  const [value, setValue] = useState(startValue);
  return (
    <Specimen label={label} className={WIDE}>
      <div className="flex w-full flex-col gap-2">
        {shown ? (
          <ChatContextStrip
            item={item}
            onRemove={() => setShown(false)}
            {...(className ? { className } : {})}
          />
        ) : null}
        <ChatComposer
          className="w-full"
          value={value}
          onChange={setValue}
          onSend={() => setValue("")}
          maxLength={1000}
        />
      </div>
    </Specimen>
  );
}

/** The strip in the chat page's dock, as the chat column holds it from lg (32 rem): above the box, inside the dock's line. */
function StripInDock() {
  const translate = useTranslations("ai.context");
  const [shown, setShown] = useState(true);
  const [value, setValue] = useState(translate("prefill.project"));
  return (
    <Specimen
      label="On the chat page: in the dock above the box, the width of the chat column from lg (32 rem), stays while chatting"
      className="w-full max-w-lg"
    >
      <div className="w-full">
        <ChatComposer
          docked
          value={value}
          onChange={setValue}
          onSend={() => setValue("")}
          maxLength={1000}
          {...(shown
            ? {
                above: (
                  <ChatContextStrip
                    item={{ kind: "project", project: PROJECT }}
                    onRemove={() => setShown(false)}
                  />
                ),
              }
            : {})}
        />
      </div>
    </Specimen>
  );
}

/** The "Asking about" strip for a home, a project and compared homes, with the pre-typed question in the box under it. */
export function ChatContextStripDemo() {
  const translate = useTranslations("ai.context");
  return (
    <div className="flex flex-col gap-10">
      <StripOverComposer
        label="Home for sale: photo, title, place and price; the box holds the pre-typed question (not sent until Send)"
        item={{ kind: "home", home: SALE_FEATURED }}
        startValue={translate("prefill.sale")}
      />
      <StripOverComposer
        label="Home for rent: the price per month, and the rent question"
        item={{ kind: "home", home: RENT_PRIME }}
        startValue={translate("prefill.rent")}
      />
      <StripOverComposer
        label="Project: photo, name, developer and the price with what it means"
        item={{ kind: "project", project: PROJECT }}
        startValue={translate("prefill.project")}
      />
      <StripOverComposer
        label="Three compared homes: the count and their photos, overlapping"
        item={{ kind: "compare", compare: COMPARE_THREE }}
        startValue={translate("prefill.compare")}
      />
      <StripOverComposer
        label="Two compared homes"
        item={{ kind: "compare", compare: COMPARE_TWO }}
        startValue={translate("prefill.compare")}
      />
      <StripOverComposer
        label="Home with no photo: the illustrated tile"
        item={{ kind: "home", home: { ...RENT_PRIME, cover: null } }}
        startValue={translate("prefill.rent")}
      />
      <StripOverComposer
        label="Project with no photo, no developer and no price: the name alone"
        item={{
          kind: "project",
          project: { href: "#project-2", name: "Marina Heights", cover: null },
        }}
        startValue={translate("prefill.project")}
      />
      <StripOverComposer
        label="Long title and place: each cut to one line; the price stays whole"
        item={{ kind: "home", home: LONG_TITLE }}
        startValue={translate("prefill.sale")}
      />
      <StripOverComposer
        label="✕ with keyboard focus (drawn here; press Tab to reach it). Pressing it takes the strip away"
        item={{ kind: "home", home: SALE_FEATURED }}
        startValue={translate("prefill.sale")}
        className={SHOW_REMOVE_FOCUS}
      />
      <StripInDock />
    </div>
  );
}
