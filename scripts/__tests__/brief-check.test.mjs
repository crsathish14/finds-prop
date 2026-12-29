import fs from "node:fs";
import { describe, expect, it } from "vitest";
import {
  briefProblems,
  CHECKLIST_FILE,
  outsidePlan,
  parseChecklist,
  plannedFiles,
  usageLines,
  usageOf,
} from "../lib/brief-check.mjs";
import { repoRoot } from "../lib/core.mjs";

const CHECKLIST =
  "## all: x\n- `all-people`: Who?\n## wording: x\n- `wording-text`: What text?\n## form: x\n- `form-fields`: Which?\n";
const PLAN =
  "### Steps\n\n1. Change the list.\n\n### Tests\n\nTest the list.\n\n### Undo\n\nRevert the pull request.";
const usage = { areas: ["src/features/home"], pages: ["/careers"] };

function brief({
  type = "form",
  answers = "- [all-people] Visitors only → yes\n- [form-fields] Name and phone, both required",
  plan = PLAN,
  files = "- src/features/careers/index.ts",
  usedBy = "- src/features/home\n- `/careers`",
} = {}) {
  return `## Task type\n${type}\n## Questions and answers\n${answers}\n## Plan\n${plan}\n## Files\n${files}\n## Used by\n${usedBy}\n`;
}
const problems = (parts, context = {}) =>
  briefProblems(brief(parts), {
    root: repoRoot,
    reviewed: true,
    checklistText: CHECKLIST,
    usage,
    ...context,
  }).join("\n");

describe("the question checklist", () => {
  const checklist = parseChecklist(fs.readFileSync(CHECKLIST_FILE, "utf8"));

  it("has topics for every type, and no topic twice", () => {
    expect([...checklist.keys()]).toEqual(
      expect.arrayContaining(["all", "wording", "page", "form", "list", "bug", "look", "database"]),
    );
    const topics = [...checklist.values()].flat().map(({ topic }) => topic);
    expect(new Set(topics).size).toBe(topics.length);
    for (const [type, items] of checklist) {
      expect(items.length, type).toBeGreaterThan(0);
      for (const { topic } of items) expect(topic.startsWith(`${type}-`), topic).toBe(true);
    }
  });

  it("reads every line that looks like a topic", () => {
    const lines = fs.readFileSync(CHECKLIST_FILE, "utf8").match(/^- /gm).length;
    expect([...checklist.values()].flat()).toHaveLength(lines);
  });
});

describe("briefProblems", () => {
  it("accepts a complete brief", () => {
    expect(problems()).toBe("");
  });

  it("wants every topic of the type and of `all`", () => {
    expect(problems({ answers: "- [form-fields] Name and phone, both required" })).toContain(
      "[all-people]",
    );
    expect(problems({ answers: "- [all-people] Visitors only → yes" })).toContain("[form-fields]");
  });

  it("wants a reason for a topic that is not relevant", () => {
    const answers = (reason) =>
      `- [all-people] Visitors only → yes\n- [form-fields] Not relevant${reason}`;
    expect(problems({ answers: answers("") })).toContain("[form-fields]");
    expect(problems({ answers: answers(": the fields stay the same") })).toBe("");
  });

  it("wants a known type", () => {
    expect(problems({ type: "thing" })).toContain("Task type");
  });

  it("wants a plan with numbered steps, tests and an undo", () => {
    expect(problems({ plan: PLAN.replace("### Undo", "### Other") })).toContain('"### Undo"');
    expect(problems({ plan: PLAN.replace("1. ", "") })).toContain("numbered list");
    expect(problems({ plan: "We will build it carefully." })).toContain('"### Steps"');
  });

  it("wants real, allowed and narrow files", () => {
    expect(problems({ files: "- src/features/careers/nothing.ts" })).toContain("does not exist");
    expect(problems({ files: "- src/features/careers/nothing.ts (new)" })).toBe("");
    expect(problems({ files: "- src/features/careers/" })).toBe("");
    expect(problems({ files: "- src/features/" })).toContain("too wide");
    expect(problems({ files: "- src/app/[locale]/" })).toContain("too wide");
    expect(problems({ files: "- package.json" })).toContain("only the owner");
    expect(problems({ files: "the list" })).toContain('"Files" must list');
  });

  it("wants everything that uses the files", () => {
    expect(problems({ usedBy: "- src/features/home" })).toContain("/careers");
  });

  it("wants the second reviewer, except when only words change", () => {
    expect(problems({}, { reviewed: false })).toContain("second reviewer");
    const words = { type: "wording", answers: "- [wording-text] Submit → Send message" };
    const context = { reviewed: false };
    expect(problems({ ...words, files: "- src/i18n/messages/en.json" }, context)).toBe("");
    expect(problems(words, context)).toContain("not only words");
  });
});

describe("the planned files", () => {
  const planned = plannedFiles(
    "## Files\n\n- `src/a.ts`\n- src/features/careers/\n* src/new.tsx (new)\nsome words\n",
  );

  it("reads one path per line", () => {
    expect(planned).toEqual([
      { file: "src/a.ts", isNew: false },
      { file: "src/features/careers/", isNew: false },
      { file: "src/new.tsx", isNew: true },
    ]);
  });

  it("finds the changes the plan does not name", () => {
    expect(
      outsidePlan(
        [
          "src/a.ts",
          "src/features/careers/queries.ts",
          "src/features/home/__tests__/home.test.tsx",
          "docs/status.md",
          "src/types/database.types.ts",
          "src/features/home/home.tsx",
        ],
        planned,
      ),
    ).toEqual(["src/features/home/home.tsx"]);
  });
});

describe("usageOf", { timeout: 30_000 }, () => {
  const importers = new Map(
    Object.entries({
      "src/features/careers/list.tsx": ["src/features/careers/index.ts"],
      "src/features/careers/index.ts": [
        "src/app/[locale]/(public)/careers/page.tsx",
        "src/features/home/row.tsx",
      ],
      "src/features/home/row.tsx": ["src/app/[locale]/(public)/page.tsx"],
      "src/app/[locale]/(public)/careers/page.tsx": [],
      "src/app/[locale]/(public)/page.tsx": [],
    }).map(([file, users]) => [file, new Set(users)]),
  );

  it("follows index files to the features, and everything to the pages", () => {
    const found = usageOf([{ file: "src/features/careers/list.tsx" }], repoRoot, importers);
    expect(found).toEqual({ areas: ["src/features/home"], pages: ["/", "/careers"] });
  });

  it("says so when nothing uses the files, and shortens a very long list of pages", () => {
    expect(usageLines({ areas: [], pages: [] })).toEqual(["- Nothing else uses these files."]);
    const pages = Array.from({ length: 40 }, (_, index) => `/page-${index}`);
    expect(usageLines({ areas: [], pages })).toEqual(["- 40 pages, most of the site"]);
  });

  it("finds the real page of a real feature", () => {
    const found = usageOf([{ file: "src/features/careers/" }], repoRoot);
    expect(found.pages).toContain("/careers");
    expect(found.areas).toContain("src/features/sitemap");
  });
});
