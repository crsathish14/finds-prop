"use client";

import { useState } from "react";
import { ContactSettingCard } from "@/components/domain/contact-setting-card";
import { InterestNotice } from "@/components/domain/interest-notice";
import { Column, Specimen } from "../frame";

/** The buyer interest notice (ADR-226) in its three states, drawn in place instead of at the top of the page. */
export function InterestNoticeDemo() {
  const common = {
    callBackLabel: "Call back",
    notNowLabel: "Not now",
    closeLabel: "Close",
    placement: "inline" as const,
  };
  return (
    <Column className="max-w-140">
      <Specimen label="A project: the builder">
        <InterestNotice
          {...common}
          question="Interested in Kadal Vista? Would you like the builder to call you?"
          countdown={{ ms: 8_000, running: false }}
        />
      </Specimen>
      <Specimen label="A home: the owner, while the answer is sent">
        <InterestNotice
          {...common}
          question="Interested in Sea view apartment in Adyar? Would you like the owner to call you?"
          pending
        />
      </Specimen>
      <Specimen label="After Call back">
        <InterestNotice
          {...common}
          question="Interested in Kadal Vista? Would you like the builder to call you?"
          thanks="Thanks. We'll pass your request to the builder."
          countdown={{ ms: 5_000, running: false }}
        />
      </Specimen>
    </Column>
  );
}

/** The dashboard's Settings tab (ADR-226): "Let builders and agents contact me", off, on and saving. */
export function ContactSettingDemo() {
  const [on, setOn] = useState(false);
  const words = {
    label: "Let builders and agents contact me",
    hint: "When you show interest in a home, findsprop may share your name and phone with its builder or agent so they can contact you. You can turn this off at any time. Details already shared stay with them.",
  };
  return (
    <Column className="max-w-2xl">
      <Specimen label="Off (try it)">
        <ContactSettingCard {...words} checked={on} onCheckedChange={setOn} />
      </Specimen>
      <Specimen label="On">
        <ContactSettingCard {...words} checked />
      </Specimen>
      <Specimen label="Saving">
        <ContactSettingCard {...words} checked pending />
      </Specimen>
    </Column>
  );
}
