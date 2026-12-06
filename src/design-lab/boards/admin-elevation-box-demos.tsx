"use client";

import { Box } from "lucide-react";
import { useState } from "react";
import {
  ElevationBox,
  type ElevationBoxProps,
  type ElevationBoxWords,
} from "@/components/domain/elevation-box";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { Specimen } from "../frame";

/**
 * The admin's "3D building" box (ADR-237, plan PR 3) in its states. Plain English, nothing goes anywhere. The 3D
 * preview is a still placeholder here, never a live 3D view: the Lab keeps its WebGL views to the Discovery board (the
 * board check has a 30 s limit). The problem sentences are what the description rules write. Every word is
 * unapproved (D8).
 */

const WORDS: ElevationBoxWords = {
  title: "3D building",
  description:
    "How this project's building looks in the 3D view. Paste the building description a Claude chat wrote from the elevation picture.",
  label: "Building description",
  hint: "JSON text, at most 16 KB. Press Check before you save.",
  status: "The 3D view draws this project's own building from the saved description.",
  check: "Check",
  looksGood: "Looks good",
  looksGoodText: "The description follows every rule. Save it to show it in the 3D view.",
  problemsTitle: "2 problems to fix",
  floorsMissing:
    "Fill in Floors (G + N) in Details and save the project first. The building's height comes from it.",
  showPreview: "Show 3D preview",
  hidePreview: "Hide 3D preview",
  save: "Save",
  saving: "Saving",
  undo: "Undo",
  undoing: "Undoing",
  remove: "Remove",
  removing: "Removing",
  removeTitle: "Remove this building?",
  removeText: "The 3D view goes back to a guessed tower. Undo brings this description back.",
  removeConfirm: "Remove",
  cancel: "Cancel",
  note: "Visitors see the change the next time they load the page. This box saves on its own: the project's Save button does not save it.",
};

const GUESSED = "No description is saved, so the 3D view draws a guessed tower.";

const DESCRIPTION = JSON.stringify(
  {
    version: 1,
    outline: { shape: "rectangle", width: 14, depth: 18 },
    ground: { stilt: true, parking: true },
    sides: {
      "1": {
        bays: [
          { width: 3, part: "window", frame: "white", sunshade: true },
          { width: 7.5, part: "balcony-frame", floors: [1, 2], railing: "glass", screen: "tree" },
          { width: 3.5, part: "boards", material: "teak", window: "framed" },
        ],
      },
    },
    top: { parapet: "overhang", terrace: { planters: true } },
    compound: { wall: true, gate: "slats" },
  },
  null,
  2,
);

const MISSPELT = DESCRIPTION.replace('"balcony-frame"', '"balconi-frame"').replace(
  '"sunshade": true',
  '"sunshade": "yes"',
);

const PROBLEMS = [
  "Side 1, bay 1: “sunshade” must be true or false.",
  "Side 1, bay 2: unknown part “balconi-frame”. Known parts: wall, band, boards, window, window-row, balcony, balcony-frame, box, screen.",
];

/** The still picture standing in for the 3D preview. */
function StillPreview() {
  return (
    <div className="grid size-full place-items-center p-4 text-center">
      <div className="flex flex-col items-center gap-2">
        <Icon icon={Box} size="lg" className="text-muted" />
        <Text tone="muted" variant="small">
          The 3D preview of the building is drawn here (not in the Lab).
        </Text>
      </div>
    </div>
  );
}

type DemoProps = Partial<Omit<ElevationBoxProps, "words" | "value" | "onChange">> & {
  words?: Partial<ElevationBoxWords>;
  initial?: string;
  id: string;
};

/** One box whose text can be typed in and whose preview opens; the buttons do nothing. */
function LiveBox({ words, initial = DESCRIPTION, id, ...props }: DemoProps) {
  const [value, setValue] = useState(initial);
  const [open, setOpen] = useState(props.previewOpen ?? false);
  return (
    <ElevationBox
      id={id}
      words={{ ...WORDS, ...words }}
      value={value}
      onChange={setValue}
      check={null}
      message={null}
      floorsMissing={false}
      hasCurrent
      hasPrevious={false}
      busy={null}
      preview={<StillPreview />}
      onCheck={() => undefined}
      onSave={() => undefined}
      onUndo={() => undefined}
      onRemove={() => undefined}
      {...props}
      previewOpen={open}
      onTogglePreview={() => setOpen((now) => !now)}
      className="w-full max-w-3xl"
    />
  );
}

export function ElevationBoxDemo() {
  return (
    <div className="flex w-full min-w-0 flex-col gap-8">
      <Specimen
        className="w-full"
        label="Saved, with an earlier one: checked and good, the preview open (a still picture here), Undo and Remove shown (Remove asks first)"
      >
        <LiveBox id="lab-building-good" check={{ ok: true }} hasPrevious previewOpen />
      </Specimen>
      <Specimen
        className="w-full"
        label="Checked with problems: the sentences the description rules write, the text box marked"
      >
        <LiveBox
          id="lab-building-problems"
          initial={MISSPELT}
          check={{ ok: false, problems: PROBLEMS }}
        />
      </Specimen>
      <Specimen
        className="w-full"
        label="No description yet and no G + N: the warning says to fill in the floors first, Save is off, no Undo or Remove"
      >
        <LiveBox
          id="lab-building-no-floors"
          initial=""
          words={{ status: GUESSED }}
          hasCurrent={false}
          floorsMissing
        />
      </Specimen>
      <Specimen
        className="w-full"
        label="After a save, and while saving: the message, every other button and the text box off"
      >
        <div className="flex w-full flex-col gap-6">
          <LiveBox
            id="lab-building-saved"
            hasPrevious
            message={{ tone: "success", text: "Saved." }}
          />
          <LiveBox id="lab-building-saving" hasPrevious busy="save" />
        </div>
      </Specimen>
    </div>
  );
}
