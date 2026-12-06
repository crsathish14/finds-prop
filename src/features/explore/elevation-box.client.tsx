"use client";

import { useTranslations } from "next-intl";
import { lazy, Suspense, useState } from "react";
import {
  ElevationBox,
  type ElevationBoxCheck,
  type ElevationBoxProps,
} from "@/components/domain/elevation-box";
import { Spinner } from "@/components/ui/spinner";
import { Text } from "@/components/ui/text";
import type { ActionResult } from "@/types/action";
import { removeProjectElevation, saveProjectElevation, undoProjectElevation } from "./actions";
import type { ElevationOutcome, ElevationRefusal, ProjectElevationState } from "./elevation/admin";
import { checkElevation, type ElevationDescription } from "./elevation/schema";

// The 3D preview (and through it the engine) is loaded only when the admin opens it.
const ElevationPreview = lazy(() =>
  import("./elevation-preview.client").then((module) => ({ default: module.ElevationPreview })),
);

type ElevationActions = {
  save: (input: {
    projectId: string;
    description: string;
  }) => Promise<ActionResult<ElevationOutcome>>;
  undo: (input: { projectId: string }) => Promise<ActionResult<ElevationOutcome>>;
  remove: (input: { projectId: string }) => Promise<ActionResult<ElevationOutcome>>;
};

const ACTIONS: ElevationActions = {
  save: saveProjectElevation,
  undo: undoProjectElevation,
  remove: removeProjectElevation,
};

export type ProjectElevationBoxProps = {
  /** The project's descriptions as `getProjectElevation` read them. */
  initial: ProjectElevationState;
  /** The three actions; the tests give their own. */
  actions?: ElevationActions;
};

type Busy = ElevationBoxProps["busy"];
type Message = ElevationBoxProps["message"];

/** The stored description as the admin reads and edits it: indented JSON, or nothing. */
function textOf(value: unknown): string {
  return value === null || value === undefined ? "" : JSON.stringify(value, null, 2);
}

/** The stored description, when it still passes the rules: what the preview starts with. */
function drawnOf(value: unknown, floors: number | null): ElevationDescription | null {
  if (value === null || value === undefined) return null;
  const check = checkElevation(value, { floors });
  return check.ok ? check.description : null;
}

/** What of the server's copy the box follows: when it changes (the project form saved a new G + N), the box takes it. */
function serverKeyOf(value: ProjectElevationState): string {
  return JSON.stringify([
    value.floorCount,
    value.propertyType,
    value.name,
    value.elevation ?? null,
    value.previous ?? null,
  ]);
}

/**
 * The admin's "3D building" box on a project (ADR-237, plan PR 3): only an apartment, a flat or an office, only while
 * FLAG_EXPLORE_3D is on, only on the admin's page (the page decides). Check runs the description rules in the browser
 * with the project's G + N, so nothing is sent; Save, Undo and Remove call the admin's actions, which check again on
 * the server. The preview draws the description that last passed Check (at first the saved one). The problem
 * sentences come from the rules themselves (`checkElevation`), in English.
 */
export function ProjectElevationBox({ initial, actions = ACTIONS }: ProjectElevationBoxProps) {
  const translate = useTranslations("admin.projectElevation");
  const errors = useTranslations("errors");
  const [state, setState] = useState(initial);
  const [text, setText] = useState(() => textOf(initial.elevation));
  const [check, setCheck] = useState<ElevationBoxCheck | null>(null);
  const [message, setMessage] = useState<Message>(null);
  const [busy, setBusy] = useState<Busy>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [drawn, setDrawn] = useState(() => drawnOf(initial.elevation, initial.floorCount));
  const [serverKey, setServerKey] = useState(() => serverKeyOf(initial));

  // The page sends a new `initial` when it renders again, such as after the project form's Save changed G + N. The box
  // then takes the server's copy (adjusting state during render, not in an effect). Text the admin changed and has
  // not saved stays in the box; the last Check is cleared, as it was made against the old floors, and what the
  // preview draws is checked again at the new floors.
  const incomingKey = serverKeyOf(initial);
  if (incomingKey !== serverKey) {
    const unedited = text === textOf(state.elevation);
    setServerKey(incomingKey);
    setState(initial);
    setCheck(null);
    if (unedited) {
      setText(textOf(initial.elevation));
      setDrawn(drawnOf(initial.elevation, initial.floorCount));
    } else {
      setDrawn(drawnOf(drawn, initial.floorCount));
    }
  }

  const hasCurrent = state.elevation !== null && state.elevation !== undefined;
  const hasPrevious = state.previous !== null && state.previous !== undefined;
  const floorsMissing = state.floorCount === null;

  function refusalText(reason: ElevationRefusal): string {
    switch (reason) {
      case "no_floors":
        return translate("floorsMissing");
      case "wrong_kind":
        return translate("refused.wrongKind");
      case "nothing_to_undo":
        return translate("refused.nothingToUndo");
    }
  }

  function runCheck() {
    setMessage(null);
    if (text.trim() === "") {
      setCheck({ ok: false, problems: [translate("empty")] });
      return;
    }
    const result = checkElevation(text, { floors: state.floorCount });
    if (result.ok) {
      setCheck({ ok: true });
      setDrawn(result.description);
    } else {
      setCheck({ ok: false, problems: result.problems });
    }
  }

  async function change(
    kind: NonNullable<Busy>,
    call: () => Promise<ActionResult<ElevationOutcome>>,
    done: string,
  ) {
    setBusy(kind);
    setMessage(null);
    try {
      const result = await call();
      if (!result.ok) {
        setMessage({ tone: "danger", text: errors(result.code) });
        return;
      }
      const answer = result.data;
      if (answer.outcome === "problems") {
        setCheck({ ok: false, problems: answer.problems });
        return;
      }
      if (answer.outcome === "refused") {
        setMessage({ tone: "warning", text: refusalText(answer.reason) });
        return;
      }
      setState(answer.state);
      setText(textOf(answer.state.elevation));
      setCheck(null);
      setDrawn(drawnOf(answer.state.elevation, answer.state.floorCount));
      setMessage({ tone: "success", text: done });
    } catch {
      setMessage({ tone: "danger", text: errors("INTERNAL") });
    } finally {
      setBusy(null);
    }
  }

  function save() {
    if (text.trim() === "") {
      setMessage(null);
      setCheck({ ok: false, problems: [translate("empty")] });
      return;
    }
    void change(
      "save",
      () => actions.save({ projectId: state.projectId, description: text }),
      translate("done.saved"),
    );
  }

  const fallback = (
    <div className="grid size-full place-items-center p-4 text-center">
      <Text tone="muted" variant="small">
        {translate("preview.no3d")}
      </Text>
    </div>
  );

  const preview = drawn ? (
    <Suspense
      fallback={
        <div className="grid size-full place-items-center">
          <Spinner size="md" label={translate("preview.loading")} />
        </div>
      }
    >
      <ElevationPreview
        projectId={state.projectId}
        name={state.name}
        propertyType={state.propertyType}
        floorCount={state.floorCount}
        description={drawn}
        label={translate("preview.label", { name: state.name })}
        fallback={fallback}
      />
    </Suspense>
  ) : (
    <div className="grid size-full place-items-center p-4 text-center">
      <Text tone="muted" variant="small">
        {translate("preview.empty")}
      </Text>
    </div>
  );

  return (
    <ElevationBox
      words={{
        title: translate("title"),
        description: translate("description"),
        label: translate("label"),
        hint: translate("hint"),
        status: hasCurrent ? translate("status.own") : translate("status.guessed"),
        check: translate("check"),
        looksGood: translate("looksGood"),
        looksGoodText: translate("looksGoodText"),
        problemsTitle: translate("problemsTitle", {
          count: check && !check.ok ? check.problems.length : 0,
        }),
        floorsMissing: translate("floorsMissing"),
        showPreview: translate("preview.show"),
        hidePreview: translate("preview.hide"),
        save: translate("save"),
        saving: translate("saving"),
        undo: translate("undo"),
        undoing: translate("undoing"),
        remove: translate("remove"),
        removing: translate("removing"),
        removeTitle: translate("removeDialog.title"),
        removeText: translate("removeDialog.text"),
        removeConfirm: translate("removeDialog.confirm"),
        cancel: translate("removeDialog.cancel"),
        note: translate("note"),
      }}
      value={text}
      onChange={(value) => {
        setText(value);
        setCheck(null);
      }}
      check={check}
      message={message}
      floorsMissing={floorsMissing}
      hasCurrent={hasCurrent}
      hasPrevious={hasPrevious}
      busy={busy}
      previewOpen={previewOpen}
      onTogglePreview={() => setPreviewOpen((open) => !open)}
      preview={preview}
      onCheck={runCheck}
      onSave={save}
      onUndo={() =>
        void change(
          "undo",
          () => actions.undo({ projectId: state.projectId }),
          translate("done.undone"),
        )
      }
      onRemove={() =>
        void change(
          "remove",
          () => actions.remove({ projectId: state.projectId }),
          translate("done.removed"),
        )
      }
    />
  );
}
