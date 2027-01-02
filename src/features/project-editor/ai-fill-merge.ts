import type { ProjectFieldName, ProjectFieldValues } from "@/components/domain/project-fields";
import { reconcile } from "./form";

/**
 * Puts what the AI filled into a draft that already has answers (builder posting plan, section 4: "fills only boxes that
 * are empty, never overwriting what the builder typed"). A box that already holds an answer is never changed: the
 * AI's value for it is counted in `kept` so the page can say so. Pure, no server call.
 */
export type MergeResult = {
  /** The draft's boxes after the merge (reconciled, as the form always holds them). */
  values: ProjectFieldValues;
  /** The boxes that were empty and are now filled: each is marked "Check this". */
  added: ProjectFieldName[];
  /** How many of the AI's boxes were left out because the draft already had an answer there. */
  kept: number;
};

/** The boxes that decide what kind of project this is; the AI never changes what they imply for answers already given. */
const KIND_BOXES: readonly ProjectFieldName[] = [
  "projectType",
  "propertyType",
  "offerType",
  "saleType",
  "plotStatus",
  "villaType",
  "projectStatus",
];

const isBlank = (value: string | (string | number)[] | undefined): boolean =>
  value === undefined || (Array.isArray(value) ? value.length === 0 : value.trim() === "");

/**
 * Whether a box has no answer yet. The RERA status starts as "not applicable", which only counts as an answer once the
 * builder has given a reason for it.
 */
function unanswered(values: ProjectFieldValues, name: ProjectFieldName): boolean {
  if (name === "reraStatus") {
    return (
      isBlank(values.reraStatus) ||
      (values.reraStatus === "not_applicable" && isBlank(values.reraNotApplicableReason))
    );
  }
  return isBlank(values[name]);
}

const same = (first: unknown, second: unknown): boolean =>
  JSON.stringify(first) === JSON.stringify(second);

function build(
  current: ProjectFieldValues,
  fill: Partial<ProjectFieldValues>,
  marks: readonly ProjectFieldName[],
  skip: readonly ProjectFieldName[],
) {
  const candidate: Record<string, unknown> = { ...current };
  const wanted: ProjectFieldName[] = [];
  let kept = 0;
  const give = (name: ProjectFieldName) => {
    const value = fill[name];
    if (value === undefined || skip.includes(name)) return;
    if (!unanswered(current, name)) {
      if (!same(value, current[name])) kept += 1;
      return;
    }
    candidate[name] = value;
    wanted.push(name);
  };
  for (const name of marks) if (name !== "reraNumber") give(name);
  // A RERA number belongs to a registered project only; it is never put on one that says "applied" or "not applicable".
  if (marks.includes("reraNumber")) {
    if (candidate.reraStatus === "registered") give("reraNumber");
  }
  return { candidate: candidate as ProjectFieldValues, wanted, kept };
}

export function mergeFillIntoDraft(
  current: ProjectFieldValues,
  fill: { values: Partial<ProjectFieldValues>; marks: readonly ProjectFieldName[] },
): MergeResult {
  let built = build(current, fill.values, fill.marks, []);
  let settled = reconcile(built.candidate);
  // The form's rules clear a box that does not fit the kind of project. If a new kind box would clear an answer the
  // builder already gave, leave the kind boxes alone: an existing answer is never lost to a fill-in.
  const before = reconcile(current);
  const lost = (Object.keys(before) as ProjectFieldName[]).some(
    (name) => !isBlank(before[name]) && isBlank(settled[name]),
  );
  if (lost) {
    built = build(current, fill.values, fill.marks, KIND_BOXES);
    settled = reconcile(built.candidate);
  }
  const added = built.wanted.filter((name) => !isBlank(settled[name]));
  return { values: settled, added, kept: built.kept };
}
