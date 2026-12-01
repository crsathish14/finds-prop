"use client";

import { useState } from "react";
import {
  BuyerInterestList,
  type InterestGroup,
  type InterestRow,
} from "@/components/domain/buyer-interest-list";

const noop = () => undefined;

const base: Omit<InterestRow, "id"> = {
  customer: "Priya Raman",
  home: "Kadal Vista",
  points: "7 points",
  earned: "Asked about it 2 · Compared it 2 · Saved it 3",
  tags: [{ label: "Opted in", tone: "success" }],
  week: "Shared this week: 0 of 3",
  send: { label: "Send to builder", disabled: false, onClick: noop },
  toggle: { label: "Dismiss", onClick: noop },
};

/** The admin's Buyer interest rows (ADR-226): a call back on top, opted in, enquired directly, shared, the note open. */
export function BuyerInterestListDemo() {
  const [note, setNote] = useState("Wants a 3 BHK on a high floor.");
  const groups: InterestGroup[] = [
    {
      id: "agent",
      title: "Meena Realty",
      tag: "Agent",
      rows: [
        {
          ...base,
          id: "call-back",
          customer: "Arun Kumar",
          home: "Sea view apartment in Adyar",
          points: "6 points",
          earned: "Asked about it 2 · Worked out EMI 2 · Came back another day 2",
          tags: [
            { label: "Asked for a call back on 30 Nov 2026", tone: "warning" },
            { label: "Not opted in", tone: "neutral" },
          ],
          note: {
            label: "Note for the builder (optional)",
            value: note,
            onChange: setNote,
            submitLabel: "Send",
            cancelLabel: "Cancel",
            onSubmit: noop,
            onCancel: noop,
          },
        },
      ],
    },
    {
      id: "builder",
      title: "Kadal Homes",
      rows: [
        { ...base, id: "opted-in" },
        {
          ...base,
          id: "enquired",
          customer: "Kavya Subramanian",
          tags: [
            { label: "Not opted in", tone: "neutral" },
            { label: "Enquired directly on 25 Nov 2026", tone: "info" },
          ],
          send: {
            label: "Send to builder",
            disabled: true,
            reason: "Enquired directly in the last 30 days.",
            onClick: noop,
          },
        },
        {
          ...base,
          id: "shared",
          customer: "No name given",
          week: "Shared this week: 3 of 3",
          tags: [
            { label: "Opted in", tone: "success" },
            { label: "Shared on 29 Nov 2026", tone: "outline" },
          ],
          send: {
            label: "Send to builder",
            disabled: true,
            reason: "Already sent for this home.",
            onClick: noop,
          },
        },
      ],
    },
  ];
  return <BuyerInterestList label="Interested customers by builder or agent" groups={groups} />;
}
