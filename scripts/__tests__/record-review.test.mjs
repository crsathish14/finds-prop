import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { keepReview } from "../../.claude/hooks/record-review.mjs";
import { wasReviewed } from "../lib/task-brief.mjs";

describe("record-review", { timeout: 30_000 }, () => {
  let repository;
  const checkout = () => ({ top: repository, branch: "feat/task" });
  const stop = (overrides = {}) =>
    keepReview(
      {
        cwd: repository,
        agent_type: "brief-reviewer",
        last_assistant_message: "Nothing found.\n\nVerdict: ready",
        ...overrides,
      },
      repository,
    );

  beforeAll(() => {
    repository = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), "record-review-")));
    const git = (...args) => execFileSync("git", args, { cwd: repository, stdio: "ignore" });
    git("init", "--initial-branch=feat/task");
    git("config", "user.name", "test");
    git("config", "user.email", "test@example.com");
    git("commit", "--allow-empty", "--no-gpg-sign", "-m", "test: start");
  });
  afterAll(() => fs.rmSync(repository, { recursive: true, force: true }));

  it("keeps only a finished review of a written brief", () => {
    expect(stop()).toBe(false); // no brief yet
    fs.mkdirSync(path.join(repository, ".task-briefs"));
    fs.writeFileSync(path.join(repository, ".task-briefs", "feat-task.md"), "## Request\n");
    expect(stop({ agent_type: "general-purpose" })).toBe(false);
    expect(stop({ last_assistant_message: "I could not read the brief." })).toBe(false);
    expect(stop({ last_assistant_message: undefined })).toBe(false);
    expect(wasReviewed(checkout())).toBe(false);
    expect(stop({ last_assistant_message: "1. Ask about phones.\n\n**Verdict: not ready**" })).toBe(
      true,
    );
    expect(wasReviewed(checkout())).toBe(true);
  });

  it("matches the agent's own file", () => {
    const agent = fs.readFileSync(".claude/agents/brief-reviewer.md", "utf8");
    expect(agent).toMatch(/^name: brief-reviewer$/m);
    expect(agent).toMatch(/^tools: Read, Grep, Glob$/m);
    expect(agent).toContain("Verdict: ready");
  });
});
