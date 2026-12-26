import { describe, expect, it } from "vitest";
import { briefReason, decideEdit, decideShell } from "../../.claude/hooks/guard-developer.mjs";
import { developerArea, groupByArea } from "../policy/developer-areas.mjs";

const BRANCH = "feat/contact-button";
const BRIEF = ".task-briefs/feat-contact-button.md";
const planned = [
  "src/app/page.tsx",
  "src/features/legal/",
  "supabase/migrations/20270101000000_new.sql",
];
const agreed = {
  state: "agreed",
  brief: BRIEF,
  planned: planned.map((file) => ({ file, isNew: false })),
};
const waiting = { state: "waiting", brief: BRIEF };
const missing = { state: "missing", brief: BRIEF };
const edit = (file, brief = agreed) => decideEdit(file, { branch: BRANCH, brief });
const shell = (command, brief = agreed, changedFiles = []) =>
  decideShell(command, { brief, changedFiles: () => changedFiles });

describe("developer areas", () => {
  it.each([
    ["src/features/auth/service.ts", "blocked", "sign-in"],
    ["src/app/[locale]/(auth)/auth/page.tsx", "blocked", "sign-in"],
    ["src/server/auth/session.ts", "blocked", "sign-in"],
    ["src/proxy.ts", "blocked", "sign-in"],
    ["package.json", "blocked", "packages"],
    ["package-lock.json", "blocked", "packages"],
    [".github/workflows/ci.yml", "blocked", "project settings"],
    [".claude/settings.json", "blocked", "project settings"],
    ["src/server/AGENTS.md", "blocked", "project settings"],
    ["next.config.ts", "blocked", "project settings"],
    ["scripts/check-pr.mjs", "blocked", "project settings"],
    ["supabase/config.toml", "blocked", "project settings"],
    ["supabase/migrations/20270101000000_new.sql", "warned", "database"],
    ["src/features/billing/service.ts", "warned", "payments"],
    ["src/features/legal/content/privacy.ts", "warned", "legal text"],
  ])("%s is %s (%s)", (file, level, area) => {
    expect(developerArea(file)).toEqual({ level, area });
  });

  it.each([
    "src/features/search/queries.ts",
    "src/i18n/messages/en.json",
    "src/config/web-search.ts",
    "src/features/authors/list.tsx",
    "docs/runbooks/dev-seed.md",
  ])("%s is an ordinary file", (file) => {
    expect(developerArea(file)).toBeNull();
  });

  it("groups the files of a change", () => {
    const { blocked, warned } = groupByArea(["package.json", "supabase/a.sql", "README.md"]);
    expect([...blocked]).toEqual([["packages", ["package.json"]]]);
    expect([...warned]).toEqual([["database", ["supabase/a.sql"]]]);
  });
});

describe("guard-developer edits", () => {
  it("refuses every edit until the brief is agreed, except the brief itself", () => {
    for (const brief of [missing, waiting]) {
      expect(edit("src/app/page.tsx", brief)).toContain("before the developer agrees");
      expect(edit(BRIEF, brief)).toBeNull();
    }
    expect(edit("src/app/page.tsx")).toBeNull();
  });

  it("refuses to write the record of the yes, or another branch's brief", () => {
    expect(edit(".task-briefs/feat-contact-button.confirmed")).not.toBeNull();
    expect(edit(".task-briefs/feat-other.md")).not.toBeNull();
  });

  it("refuses a blocked area even with an agreed brief, and allows a warned one", () => {
    expect(edit("src/features/auth/service.ts")).toContain("sign-in");
    expect(edit("package.json")).toContain("packages");
    expect(edit(".claude/settings.json")).toContain("project settings");
    expect(edit("supabase/migrations/20270101000000_new.sql")).toBeNull();
    expect(edit("src/features/legal/words.ts")).toBeNull();
  });

  it("refuses a file the agreed plan does not name, but not its tests or documents", () => {
    expect(edit("src/features/search/queries.ts")).toContain("does not name");
    expect(edit("src/features/search/__tests__/queries.test.ts")).toBeNull();
    expect(edit("docs/runbooks/dev-seed.md")).toBeNull();
    expect(shell("git push", agreed, ["src/app/page.tsx"])).toBeNull();
    expect(shell("git push", agreed, ["src/features/search/queries.ts"])).toContain(
      "does not name",
    );
  });

  it("tells Claude which headings are empty", () => {
    const reason = briefReason({ state: "incomplete", brief: BRIEF, missing: ["Risks"] });
    expect(reason).toContain("Risks");
  });
});

describe("guard-developer commands", () => {
  it.each([
    "git commit -m wip",
    "git -C ../x commit -m wip",
    "git add -A && git commit -m wip",
    "git push -u origin feat/contact-button",
    "gh pr create --base develop",
  ])("refuses %s until the brief is agreed", (command) => {
    expect(shell(command, waiting)).toContain("before the developer agrees");
    expect(shell(command)).toBeNull();
  });

  it.each([
    "git status",
    "git switch -c feat/x origin/develop",
    "npm ci",
    "npm run check",
    "gh pr list",
  ])("allows %s at any time", (command) => expect(shell(command, missing)).toBeNull());

  it.each([
    "npm install lodash",
    "npm i lodash",
    "npm uninstall zod",
    "pnpm add zod",
    "npm update",
  ])("refuses %s", (command) => expect(shell(command)).toContain("packages"));

  it("refuses to push blocked files that were written another way", () => {
    expect(shell("git push", agreed, ["src/proxy.ts"])).toContain("sign-in");
    expect(shell("git push", agreed, ["supabase/migrations/20270101000000_new.sql"])).toBeNull();
  });

  it("keeps a chat to its own branch", () => {
    const inChat = (command, ownBranch) =>
      decideShell(command, { branch: BRANCH, brief: agreed, ownBranch });
    for (const command of [
      "git switch -c feat/second origin/develop",
      "git checkout -b feat/second",
      "git worktree add ../second -b feat/second",
    ]) {
      expect(inChat(command, BRANCH), command).toContain("new chat");
      expect(inChat(command, null), command).toBeNull();
    }
    expect(inChat("git commit -m wip", BRANCH)).toBeNull();
    expect(inChat("git commit -m wip", "feat/first")).toContain("new chat");
    expect(inChat("git switch develop", BRANCH)).toBeNull();
    expect(
      decideEdit(BRIEF, { branch: BRANCH, brief: missing, ownBranch: "feat/first" }),
    ).toContain("new chat");
  });

  it("refuses a command that touches the record of the yes", () => {
    expect(shell("echo abc > .task-briefs/feat-contact-button.confirmed")).toContain("own message");
    expect(shell("touch .task-briefs/feat-contact-button.reviewed")).toContain("reviewer");
  });
});
