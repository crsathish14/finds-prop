import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { respond } from "../../.claude/hooks/confirm-task.mjs";
import { judge } from "../../.claude/hooks/guard-developer.mjs";
import { CHECKLIST_FILE } from "../lib/brief-check.mjs";
import {
  BRIEF_HEADINGS,
  briefState,
  checkoutOf,
  isPlainYes,
  missingHeadings,
} from "../lib/task-brief.mjs";

const ANSWERS = {
  "Task type": "wording",
  "Questions and answers": ["wording-text", "wording-places", "wording-agreed"]
    .map((topic) => `- [${topic}] Settled with the developer.`)
    .join("\n"),
  Plan: "### Steps\n\n1. Change the text.\n\n### Tests\n\nRead the page.\n\n### Undo\n\nRevert the change.",
  Files: "- src/i18n/messages/en.json",
  "Used by": "- Nothing else uses these files.",
};
const COMPLETE = BRIEF_HEADINGS.map(
  (heading) => `## ${heading}\n\n${ANSWERS[heading] ?? "Enough words to count."}\n`,
).join("\n");

describe("isPlainYes", () => {
  it.each([
    "yes",
    "Yes.",
    "ok go ahead",
    "Yes, please build it",
    "looks good, proceed",
    "approved",
  ])("accepts %s", (prompt) => expect(isPlainYes(prompt)).toBe(true));

  it.each([
    "",
    "no",
    "yes but make it blue",
    "ok what about the phone layout",
    "not yet, wait",
    "looks good",
    "go to the home page and change the title",
    undefined,
  ])("does not accept %s", (prompt) => expect(isPlainYes(prompt)).toBe(false));
});

describe("missingHeadings", () => {
  it("wants every heading with something under it, and ignores comments", () => {
    expect(missingHeadings(COMPLETE)).toEqual([]);
    expect(missingHeadings("")).toEqual(BRIEF_HEADINGS);
    expect(
      missingHeadings(COMPLETE.replace("## Risks\n\nEnough words to count.", "## Risks")),
    ).toEqual(["Risks"]);
    expect(missingHeadings("## Risks\n<!-- a long comment here -->")).toContain("Risks");
  });
});

describe("the whole step in a real repository", { timeout: 30_000 }, () => {
  let folder;
  let repository;
  const briefFile = () => path.join(repository, ".task-briefs", "feat-task.md");
  const checkout = () => checkoutOf(repository, repository);
  const editPage = () =>
    judge(
      {
        cwd: repository,
        tool_name: "Edit",
        tool_input: { file_path: path.join(repository, "src", "i18n", "messages", "en.json") },
      },
      repository,
    );

  beforeAll(() => {
    folder = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), "confirm-task-")));
    repository = path.join(folder, "repository");
    fs.mkdirSync(repository);
    const git = (...args) => execFileSync("git", args, { cwd: repository, stdio: "ignore" });
    git("init", "--initial-branch=feat/task");
    git("config", "user.name", "test");
    git("config", "user.email", "test@example.com");
    git("commit", "--allow-empty", "--no-gpg-sign", "-m", "test: start");
  });
  beforeEach(() => {
    fs.rmSync(path.join(repository, ".task-briefs"), { recursive: true, force: true });
    fs.mkdirSync(path.join(repository, ".task-briefs"));
    for (const file of [CHECKLIST_FILE, "src/i18n/messages/en.json"]) {
      fs.mkdirSync(path.dirname(path.join(repository, file)), { recursive: true });
      fs.copyFileSync(file, path.join(repository, file));
    }
  });
  afterAll(() => fs.rmSync(folder, { recursive: true, force: true }));

  it("blocks, records the yes, then allows", () => {
    expect(editPage()).toContain("no task brief");
    fs.writeFileSync(briefFile(), COMPLETE);
    expect(editPage()).toContain("has not agreed");
    expect(respond("what about phones?", checkout())).toContain("start-task.md");
    expect(briefState(checkout()).state).toBe("waiting");
    expect(respond("yes", checkout())).toContain("in one go");
    expect(editPage()).toBeNull();
    expect(respond("how is it going?", checkout())).toBe("");
  });

  it("ties the chat to its branch, also from another branch", () => {
    fs.writeFileSync(briefFile(), COMPLETE);
    expect(respond("yes", checkout(), "chat-1")).toContain("in one go");
    expect(respond("also change the footer", checkout(), "chat-1")).toContain("open a new chat");
    expect(respond("also change the footer", checkout(), "chat-2")).toBe("");
    const other = { ...checkout(), branch: "feat/second" };
    expect(respond("change the footer", other, "chat-1")).toContain("feat/task");
    expect(respond("change the footer", other, "chat-2")).toContain("start-task.md");
    const second = { command: "git switch -c feat/second origin/develop" };
    const input = { cwd: repository, tool_name: "Bash", tool_input: second };
    expect(judge({ ...input, session_id: "chat-1" }, repository)).toContain("new chat");
    expect(judge({ ...input, session_id: "chat-2" }, repository)).toBeNull();
  });

  it("does not record a yes for a brief with an open topic, and says which", () => {
    fs.writeFileSync(briefFile(), COMPLETE.replace("[wording-places]", "[other]"));
    const answer = respond("yes", checkout());
    expect(answer).toContain("NOT recorded");
    expect(answer).toContain("wording-places");
    expect(briefState(checkout()).state).toBe("waiting");
  });

  it("asks again when the brief changes after the yes", () => {
    fs.writeFileSync(briefFile(), COMPLETE);
    respond("yes", checkout());
    fs.appendFileSync(briefFile(), "\nAlso change the footer.\n");
    expect(editPage()).toContain("changed after");
  });

  it("does not take a yes for a brief that is missing or unfinished", () => {
    respond("yes", checkout());
    expect(briefState(checkout()).state).toBe("missing");
    fs.writeFileSync(briefFile(), "## Requirement\n\nEnough words to count.\n");
    respond("yes", checkout());
    expect(briefState(checkout()).state).toBe("incomplete");
  });

  it("leaves files outside the repository alone", () => {
    const outside = { cwd: repository, tool_input: { file_path: path.join(folder, "notes.md") } };
    expect(judge(outside, repository)).toBeNull();
  });

  it("gives PowerShell the same refusals as Bash", () => {
    const push = { command: "git push --force origin feat/task" };
    const input = { cwd: repository, tool_name: "PowerShell", tool_input: push };
    expect(judge(input, repository)).toContain("Force-pushing");
  });

  it("runs as real hooks: a developer is stopped, the owner is not", () => {
    const run = (hook, login, input) => {
      const settings = path.join(folder, `gh-${login}`);
      fs.mkdirSync(settings, { recursive: true });
      fs.writeFileSync(
        path.join(settings, "hosts.yml"),
        `github.com:\n    git_protocol: https\n    user: ${login}\n`,
      );
      return spawnSync(process.execPath, [path.resolve(".claude/hooks", hook)], {
        input: JSON.stringify({ cwd: repository, ...input }),
        encoding: "utf8",
        env: { ...process.env, CLAUDE_PROJECT_DIR: repository, GH_CONFIG_DIR: settings },
      });
    };
    const edit = { tool_name: "Edit", tool_input: { file_path: "src/page.tsx" } };
    expect(run("guard-developer.mjs", "someone", edit).status).toBe(2);
    expect(run("guard-developer.mjs", "crsathish14", edit).status).toBe(0);
    expect(run("confirm-task.mjs", "someone", { prompt: "add a banner" }).stdout).toContain(
      "start-task.md",
    );
    expect(run("confirm-task.mjs", "crsathish14", { prompt: "add a banner" }).stdout).toBe("");
  });
});
