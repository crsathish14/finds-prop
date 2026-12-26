// The task brief: what a developer agreed with Claude before anything is built
// (docs/engineering/playbooks/start-task.md). Shared by the hooks guard-developer.mjs, which refuses to
// build without an agreed brief, confirm-task.mjs, which records the developer's own "yes", and
// record-review.mjs, which records that the second reviewer read the brief. brief-check.mjs judges what
// the brief says. The brief and the records live in .task-briefs/, which Git ignores.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { plannedFiles, sectionsOf } from "./brief-check.mjs";
import { OWNER_LOGIN } from "../policy/developer-areas.mjs";

export const BRIEF_FOLDER = ".task-briefs";
/** Each heading with the fewest characters that can be an answer. */
const HEADING_LENGTHS = {
  Request: 10,
  "Task type": 3,
  Requirement: 10,
  "What it affects": 10,
  "What stays the same": 10,
  Risks: 4,
  "Questions and answers": 10,
  Plan: 30,
  Files: 5,
  "Used by": 3,
  "Second review": 4,
};
export const BRIEF_HEADINGS = Object.keys(HEADING_LENGTHS);

function lines(command, args, cwd) {
  return execFileSync(command, args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
    timeout: 10_000,
  })
    .trim()
    .split(/\r?\n/);
}

/** Reads the GitHub CLI's own settings file, so no network. Nobody signed in counts as a developer. */
export function isOwner(cwd) {
  try {
    const [login] = lines("gh", ["config", "get", "-h", "github.com", "user"], cwd);
    return login.toLowerCase() === OWNER_LOGIN.toLowerCase();
  } catch {
    return false;
  }
}

/**
 * The checkout that holds a folder (or its nearest existing parent), as `{ top, branch, common }`. Null when
 * the folder is outside the project's repository. A worktree is its own checkout with its own branch.
 */
export function checkoutOf(folder, projectRoot) {
  let existing = path.resolve(folder);
  while (!fs.existsSync(existing) && path.dirname(existing) !== existing)
    existing = path.dirname(existing);
  try {
    const query = ["rev-parse", "--path-format=absolute", "--git-common-dir", "--show-toplevel"];
    const [common, top] = lines("git", query, existing);
    const [projectCommon] = lines("git", query, projectRoot);
    if (common.toLowerCase() !== projectCommon.toLowerCase()) return null;
    const [branch] = lines("git", ["rev-parse", "--abbrev-ref", "HEAD"], existing);
    return { top, branch, common };
  } catch {
    return null;
  }
}

export function briefPaths(branch) {
  const name = branch.replace(/[^\w.-]+/g, "-");
  return {
    brief: `${BRIEF_FOLDER}/${name}.md`,
    record: `${BRIEF_FOLDER}/${name}.confirmed`,
    review: `${BRIEF_FOLDER}/${name}.reviewed`,
  };
}

/** The headings that are missing or have almost nothing under them. */
export function missingHeadings(text) {
  const sections = sectionsOf(text);
  return BRIEF_HEADINGS.filter(
    (heading) => (sections.get(heading.toLowerCase()) ?? "").length < HEADING_LENGTHS[heading],
  );
}

export function fingerprint(text) {
  return createHash("sha256").update(text.replace(/\r\n/g, "\n").trim()).digest("hex");
}

/**
 * - `missing`: no brief yet
 * - `incomplete`: a heading is empty
 * - `waiting`: complete, but the developer has not said yes, or it changed after the yes
 * - `agreed`: the developer said yes to exactly this text
 * `planned` are the files the brief names.
 * @returns {{ state: "missing"|"incomplete"|"waiting"|"agreed", brief: string, missing?: string[], planned?: object[] }}
 */
export function briefState({ top, branch }) {
  const { brief, record } = briefPaths(branch);
  const briefFile = path.join(top, brief);
  if (!fs.existsSync(briefFile)) return { state: "missing", brief };
  const text = fs.readFileSync(briefFile, "utf8");
  const missing = missingHeadings(text);
  if (missing.length > 0) return { state: "incomplete", brief, missing };
  const recordFile = path.join(top, record);
  const agreed =
    fs.existsSync(recordFile) && fs.readFileSync(recordFile, "utf8").trim() === fingerprint(text);
  return { state: agreed ? "agreed" : "waiting", brief, planned: plannedFiles(text) };
}

export function recordAgreement({ top, branch }) {
  const { brief, record } = briefPaths(branch);
  const text = fs.readFileSync(path.join(top, brief), "utf8");
  fs.writeFileSync(path.join(top, record), `${fingerprint(text)}\n`);
}

/** Keeps the reviewer's report. Only a finished review of a written brief counts. */
export function recordReview({ top, branch }, report) {
  const { brief, review } = briefPaths(branch);
  if (!/^\W*Verdict:\s*(not )?ready\b/im.test(report ?? "")) return false;
  if (!fs.existsSync(path.join(top, brief))) return false;
  fs.writeFileSync(path.join(top, review), `${report.trim()}\n`);
  return true;
}

export function wasReviewed({ top, branch }) {
  return fs.existsSync(path.join(top, briefPaths(branch).review));
}

// One chat builds one pull request (owner decision, 26 Dec 2026). The branch a chat agreed is kept in
// the Git folder, which every worktree shares, under the chat's session id.
const chatFile = (common, chat) =>
  path.join(common, "task-chats", String(chat).replace(/[^\w-]+/g, "-"));

export function rememberChat({ common, branch }, chat) {
  if (!chat) return;
  fs.mkdirSync(path.join(common, "task-chats"), { recursive: true });
  fs.writeFileSync(chatFile(common, chat), `${branch}\n`);
}

/** The branch this chat already builds, or null. */
export function chatBranch({ common }, chat) {
  if (!chat || !fs.existsSync(chatFile(common, chat))) return null;
  return fs.readFileSync(chatFile(common, chat), "utf8").trim();
}

const YES = new Set(
  "yes yep yeah ok okay sure proceed confirm confirmed approve approved go build start correct".split(
    " ",
  ),
);
const FILLER = new Set(
  "please ahead it that this now all good looks fine great perfect thanks thank you do can the and then lets with is".split(
    " ",
  ),
);

/**
 * A plain yes and nothing else. "Yes, but make it blue" changes the requirement, so it is not a yes:
 * the brief is updated and shown again.
 */
export function isPlainYes(prompt) {
  const said = String(prompt ?? "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .split(/[\s.,!:;-]+/)
    .filter(Boolean);
  return (
    said.length > 0 &&
    said.length <= 12 &&
    said.some((word) => YES.has(word)) &&
    said.every((word) => YES.has(word) || FILLER.has(word))
  );
}
