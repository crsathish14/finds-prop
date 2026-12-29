// Claude Code SubagentStop hook for the brief-reviewer agent (.claude/agents/brief-reviewer.md).
// Keeps the reviewer's report next to the task brief. confirm-task.mjs wants that report before it
// records a developer's "yes", and Claude cannot write it itself (guard-developer.mjs). Never blocks.
// Tested in scripts/__tests__/record-review.test.mjs.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkoutOf, recordReview } from "../../scripts/lib/task-brief.mjs";

/** @returns {boolean} whether the review was kept */
export function keepReview(input, projectRoot) {
  if (input?.agent_type !== "brief-reviewer") return false;
  const checkout = checkoutOf(input.cwd ?? projectRoot, projectRoot);
  return checkout ? recordReview(checkout, input.last_assistant_message) : false;
}

function main() {
  let raw = "";
  process.stdin.setEncoding("utf8");
  process.stdin.on("data", (chunk) => (raw += chunk));
  process.stdin.on("end", () => {
    try {
      keepReview(JSON.parse(raw), process.env.CLAUDE_PROJECT_DIR ?? process.cwd());
    } catch {
      // without a record the brief stays unreviewed, and confirm-task says so
    }
    process.exit(0);
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
