// Claude Code UserPromptSubmit hook, for developers only (the owner's sessions are never affected).
// It records the developer's plain "yes" to the task brief of the current branch, because this hook
// sees what the person typed and Claude cannot write that record itself. Until then it reminds Claude
// to understand and ask first. Never blocks a message.
// Tested in scripts/__tests__/confirm-task.test.mjs.
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  briefState,
  checkoutOf,
  isOwner,
  isPlainYes,
  recordAgreement,
} from "../../scripts/lib/task-brief.mjs";

/** @returns {string} what Claude is told along with the message; empty for nothing */
export function respond(prompt, checkout) {
  if (!checkout) return "";
  const { state, brief } = briefState(checkout);
  if (state === "agreed") return "";
  if (state === "waiting" && isPlainYes(prompt)) {
    recordAgreement(checkout);
    return `The developer agreed ${brief}. Build all of it now in one go: implement, test, commit, push and open the pull request into develop. Stop only if you find something that changes the brief.`;
  }
  return "This person is a developer, not the owner. If the message asks for a change to the project, follow docs/engineering/playbooks/start-task.md first: understand it, check what else uses it, ask every question together, write the brief and wait for their yes. Questions that change nothing need no brief.";
}

function main() {
  let raw = "";
  process.stdin.setEncoding("utf8");
  process.stdin.on("data", (chunk) => (raw += chunk));
  process.stdin.on("end", () => {
    try {
      const projectRoot = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
      if (!isOwner(projectRoot)) {
        const input = JSON.parse(raw);
        const text = respond(input.prompt, checkoutOf(input.cwd ?? projectRoot, projectRoot));
        if (text) process.stdout.write(text);
      }
    } catch {
      // a reminder that fails must not stop the person's message; guard-developer still blocks edits
    }
    process.exit(0);
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
