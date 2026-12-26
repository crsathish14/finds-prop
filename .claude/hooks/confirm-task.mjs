// Claude Code UserPromptSubmit hook, for developers only (the owner's sessions are never affected).
// It records the developer's plain "yes" to the task brief of the current branch, because this hook
// sees what the person typed and Claude cannot write that record itself. Until then it reminds Claude
// to understand and ask first. Never blocks a message.
// Tested in scripts/__tests__/confirm-task.test.mjs.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { briefProblems } from "../../scripts/lib/brief-check.mjs";
import {
  briefState,
  chatBranch,
  checkoutOf,
  isOwner,
  isPlainYes,
  recordAgreement,
  rememberChat,
  wasReviewed,
} from "../../scripts/lib/task-brief.mjs";

/** @returns {string} what Claude is told along with the message; empty for nothing */
export function respond(prompt, checkout, chat) {
  if (!checkout) return "";
  const { state, brief } = briefState(checkout);
  const ownBranch = chatBranch(checkout, chat);
  if (ownBranch && (state === "agreed" || ownBranch !== checkout.branch))
    return `This chat builds one task, on ${ownBranch}. Finishing, correcting or explaining that task belongs here. If the message asks for a different change, do not start it: tell the developer to open a new chat for it, and give them a sentence they can paste there.`;
  if (state === "agreed") return "";
  if (state === "waiting" && isPlainYes(prompt)) {
    const text = fs.readFileSync(path.join(checkout.top, brief), "utf8");
    const problems = briefProblems(text, { root: checkout.top, reviewed: wasReviewed(checkout) });
    if (problems.length > 0)
      return `The developer said yes, but it is NOT recorded, because ${brief} is not ready. Put these right, ask the developer whatever is still open, show the brief again and ask for a new yes:\n${problems.map((problem) => `- ${problem}`).join("\n")}`;
    recordAgreement(checkout);
    rememberChat(checkout, chat);
    return `The developer agreed ${brief}. Follow its plan and build all of it now in one go: implement, test, commit, push and open the pull request into develop. Stop only if you find something that changes the brief.`;
  }
  return "This person is a developer, not the owner. If the message asks for a change to the project, follow docs/engineering/playbooks/start-task.md first: understand it, check what else uses it, ask every question together, write the brief with its plan, have it reviewed and wait for their yes. Questions that change nothing need no brief.";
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
        const text = respond(
          input.prompt,
          checkoutOf(input.cwd ?? projectRoot, projectRoot),
          input.session_id,
        );
        if (text) process.stdout.write(text);
      }
    } catch {
      // a reminder that fails must not stop the person's message; guard-developer still blocks edits
    }
    process.exit(0);
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
