// Helps Claude prepare a developer's task brief (docs/engineering/playbooks/start-task.md).
//   node scripts/task-brief.mjs impact <file or folder/> ...   everything that uses these files
//   node scripts/task-brief.mjs check                          what the current branch's brief still lacks
import fs from "node:fs";
import path from "node:path";
import { briefProblems, usageLines, usageOf } from "./lib/brief-check.mjs";
import { isMain, repoRoot } from "./lib/core.mjs";
import { briefPaths, briefState, checkoutOf, wasReviewed } from "./lib/task-brief.mjs";

function impact(files) {
  const planned = files.map((file) => ({ file: file.replace(/\\/g, "/"), isNew: false }));
  const missing = planned.filter(({ file }) => !fs.existsSync(path.join(repoRoot, file)));
  if (planned.length === 0 || missing.length > 0) {
    console.error(`Name existing files. Not found: ${missing.map(({ file }) => file).join(", ")}`);
    return 1;
  }
  console.log(["## Used by", "", ...usageLines(usageOf(planned, repoRoot))].join("\n"));
  return 0;
}

function check() {
  const checkout = checkoutOf(repoRoot, repoRoot);
  const { state, brief, missing = [] } = briefState(checkout);
  if (state === "missing" || state === "incomplete") {
    console.error(state === "missing" ? `${brief} does not exist` : `empty: ${missing.join(", ")}`);
    return 1;
  }
  const text = fs.readFileSync(path.join(repoRoot, briefPaths(checkout.branch).brief), "utf8");
  const problems = briefProblems(text, { root: repoRoot, reviewed: wasReviewed(checkout) });
  for (const problem of problems) console.error(`- ${problem}`);
  if (problems.length === 0) console.log(`${brief}: complete; show it and ask for the yes`);
  return problems.length === 0 ? 0 : 1;
}

if (isMain(import.meta.url)) {
  const [command, ...rest] = process.argv.slice(2);
  if (command === "impact") process.exitCode = impact(rest);
  else if (command === "check") process.exitCode = check();
  else {
    console.error("Usage: node scripts/task-brief.mjs impact <files> | check");
    process.exitCode = 1;
  }
}
