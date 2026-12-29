// Claude Code PreToolUse hook for Bash, PowerShell and every edit tool: rules for developers only.
// The owner's sessions (GitHub CLI signed in as the owner) are never affected.
//  - nothing is edited, committed, pushed or opened as a pull request until the developer has agreed
//    a task brief (docs/engineering/playbooks/start-task.md)
//  - one chat builds one pull request; a second task needs a new chat
//  - only the files that the agreed plan names are changed; anything else goes back to the developer
//  - sign-in, packages and project settings are not built for a developer (scripts/policy/developer-areas.mjs)
//  - PowerShell commands get the same guard as Bash commands (guard-bash.mjs)
// Exit 2 with a reason on stderr blocks the call. CI repeats the area rules (check-pr.mjs).
// The pure decide functions are unit tested (scripts/__tests__/guard-developer.test.mjs).
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { outsidePlan } from "../../scripts/lib/brief-check.mjs";
import {
  briefPaths,
  briefState,
  chatBranch,
  checkoutOf,
  isOwner,
} from "../../scripts/lib/task-brief.mjs";
import { developerArea, groupByArea } from "../../scripts/policy/developer-areas.mjs";
import { decide as decideCommand, splitSegments } from "./guard-bash.mjs";

const PLAYBOOK = "docs/engineering/playbooks/start-task.md";
const PACKAGE_MANAGERS = /^(npm|pnpm|yarn|bun)(\.cmd|\.exe)?$/i;
const PACKAGE_CHANGE = new Set(
  "install i add uninstall remove rm un update up upgrade link pkg dedupe".split(" "),
);
const NEEDS_BRIEF = /\bgit(\s+-\S+(\s+\S+)?)*\s+(commit|push)\b|\bgh(\.exe)?\s+pr\s+create\b/i;
const PUBLISHES = /\bgit(\s+-\S+(\s+\S+)?)*\s+push\b|\bgh(\.exe)?\s+pr\s+create\b/i;

const blockedMessage = (area) =>
  `A developer's task cannot change ${area}. Do not build it and do not work around it. Tell the developer that only the owner can do this part, and offer to write the request down for the owner.`;

const NEW_BRANCH =
  /\bgit(\s+-\S+(\s+\S+)?)*\s+(switch\s+(-c|-C|--create)|checkout\s+(-b|-B)|worktree\s+add)\b/;

const newChatMessage = (ownBranch) =>
  `This chat already builds ${ownBranch}, and one chat builds one pull request. Do not start another task here. Tell the developer to open a new chat for it, and give them a sentence they can paste there.`;

const outsideMessage = (files, brief) =>
  `The agreed plan does not name ${files.slice(0, 8).join(", ")}${files.length > 8 ? ", ..." : ""}. Do not work around it. If the task does not need the change, leave it out. If it does, add the file and the reason to ${brief}, run "node scripts/task-brief.mjs impact" on it, tell the developer in plain words what else would change, and ask for a new yes.`;

/** The reason building may not start yet, or null when the brief is agreed. */
export function briefReason({ state, brief, missing = [] }) {
  if (state === "agreed") return null;
  const steps = {
    missing: `There is no task brief yet. Follow ${PLAYBOOK}: understand the request, check what else uses it, ask your questions, then write ${brief} with its plan.`,
    incomplete: `${brief} is not finished: ${missing.join(", ")}. Follow ${PLAYBOOK}.`,
    waiting: `The developer has not agreed ${brief}, or it changed after they did. Show it in the chat and ask them to reply "yes". Their own message records it; you cannot.`,
  };
  return `Nothing is built before the developer agrees. ${steps[state]}`;
}

/** @returns {string|null} the reason to block, or null */
export function decideEdit(file, { branch, brief, ownBranch = null }) {
  if (ownBranch && ownBranch !== branch) return newChatMessage(ownBranch);
  const paths = briefPaths(branch);
  if (file === paths.brief) return null;
  if (file.startsWith(".task-briefs/"))
    return `Only ${paths.brief} can be written here. The developer's own "yes" and the reviewer make the other files.`;
  const area = developerArea(file);
  if (area?.level === "blocked") return blockedMessage(area.area);
  const reason = briefReason(brief);
  if (reason) return reason;
  const outside = outsidePlan([file], brief.planned ?? []);
  return outside.length > 0 ? outsideMessage(outside, brief.brief) : null;
}

/** @returns {string|null} the reason to block, or null */
export function decideShell(command, { branch, brief, ownBranch = null, changedFiles = () => [] }) {
  if (/\.(confirmed|reviewed)\b|\btask-chats\b/i.test(command))
    return 'The records of the developer\'s "yes" and of the review are made by their own message and by the reviewer, never by a command.';
  for (const segment of splitSegments(command)) {
    const words = segment.split(/\s+/);
    if (!PACKAGE_MANAGERS.test(words[0])) continue;
    const action = words.slice(1).find((word) => !word.startsWith("-")) ?? "";
    if (PACKAGE_CHANGE.has(action.toLowerCase()))
      return `${blockedMessage("packages")} To install what the project already uses, run "npm ci".`;
  }
  if (ownBranch && NEW_BRANCH.test(command)) return newChatMessage(ownBranch);
  if (!NEEDS_BRIEF.test(command)) return null;
  if (ownBranch && ownBranch !== branch) return newChatMessage(ownBranch);
  const reason = briefReason(brief);
  if (reason) return reason;
  if (PUBLISHES.test(command)) {
    const files = changedFiles();
    const [area] = groupByArea(files).blocked.keys();
    if (area) return blockedMessage(area);
    const outside = outsidePlan(files, brief.planned ?? []);
    if (outside.length > 0) return outsideMessage(outside, brief.brief);
  }
  return null;
}

function changedSinceDevelop(cwd) {
  try {
    return execFileSync("git", ["diff", "--name-only", "origin/develop...HEAD"], {
      cwd,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    })
      .split("\n")
      .filter(Boolean);
  } catch {
    return []; // CI repeats the check on the pull request
  }
}

export function judge(input, projectRoot) {
  const cwd = input?.cwd ?? projectRoot;
  const command = input?.tool_input?.command;
  if (typeof command === "string") {
    const checkout = checkoutOf(cwd, projectRoot);
    if (!checkout) return null;
    if (input.tool_name === "PowerShell") {
      const result = decideCommand(command, { branch: checkout.branch });
      if (result.decision === "deny") return result.reason;
    }
    return decideShell(command, {
      branch: checkout.branch,
      ownBranch: chatBranch(checkout, input.session_id),
      brief: briefState(checkout),
      changedFiles: () => changedSinceDevelop(cwd),
    });
  }
  const filePath = input?.tool_input?.file_path ?? input?.tool_input?.notebook_path;
  if (typeof filePath !== "string") return null;
  const absolute = path.resolve(cwd, filePath);
  const checkout = checkoutOf(path.dirname(absolute), projectRoot);
  if (!checkout) return null; // outside this repository
  const file = path.relative(checkout.top, absolute).replace(/\\/g, "/");
  return decideEdit(file, {
    branch: checkout.branch,
    ownBranch: chatBranch(checkout, input.session_id),
    brief: briefState(checkout),
  });
}

function main() {
  let raw = "";
  process.stdin.setEncoding("utf8");
  process.stdin.on("data", (chunk) => (raw += chunk));
  process.stdin.on("end", () => {
    const projectRoot = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
    if (isOwner(projectRoot)) process.exit(0);
    let reason;
    try {
      reason = judge(JSON.parse(raw), projectRoot);
    } catch {
      reason = "could not read the hook input; blocking to stay safe.";
    }
    if (reason) {
      process.stderr.write(`Blocked by guard-developer: ${reason}\n`);
      process.exit(2);
    }
    process.exit(0);
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
