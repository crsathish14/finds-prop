// The full check of a developer's task brief, made before their "yes" is recorded
// (docs/engineering/playbooks/start-task.md): every checklist topic is settled, the build plan is
// complete, the planned files are real and allowed, everything that uses them is named, and a second
// reviewer has read it. The checklist is docs/engineering/playbooks/question-checklist.md.
import fs from "node:fs";
import path from "node:path";
import { developerArea } from "../policy/developer-areas.mjs";
import { listFiles } from "./core.mjs";

export const CHECKLIST_FILE = "docs/engineering/playbooks/question-checklist.md";
export const PLAN_PARTS = ["Steps", "Tests", "Undo"];
const MOST_PAGES = 25;

/** The `## ` sections of a brief, by lower-case heading, without comments. */
export function sectionsOf(text) {
  const plain = text.replace(/\r\n/g, "\n").replace(/<!--[\s\S]*?-->/g, "");
  const sections = new Map();
  for (const part of plain.split(/^##\s+/m).slice(1)) {
    const [heading, ...rest] = part.split("\n");
    sections.set(heading.trim().toLowerCase(), rest.join("\n").trim());
  }
  return sections;
}

/** @returns {Map<string, { topic: string, question: string }[]>} the topics of each task type */
export function parseChecklist(text) {
  const checklist = new Map();
  let topics = null;
  for (const line of text.split(/\r?\n/)) {
    const type = /^##\s+([a-z]+):/.exec(line)?.[1];
    if (type) checklist.set(type, (topics = []));
    const item = /^-\s+`([a-z-]+)`:\s*(\S.*)$/.exec(line);
    if (item && topics) topics.push({ topic: item[1], question: item[2] });
  }
  return checklist;
}

export function taskTypes(text) {
  return (sectionsOf(text).get("task type") ?? "")
    .toLowerCase()
    .split(/[\s,]+/)
    .filter(Boolean);
}

export const isOnlyWording = (types) => types.length === 1 && types[0] === "wording";

function checkTopics(types, answers, checklist) {
  const problems = [];
  const known = [...checklist.keys()].filter((type) => type !== "all");
  const unknown = types.filter((type) => !checklist.has(type));
  if (types.length === 0 || unknown.length > 0)
    return [`"Task type" must be "all" or one or more of: ${known.join(", ")}.`];
  const wanted = isOnlyWording(types) ? types : [...new Set(["all", ...types])];
  for (const { topic, question } of wanted.flatMap((type) => checklist.get(type))) {
    const line = answers.split("\n").find((candidate) => candidate.includes(`[${topic}]`));
    const answer = line?.slice(line.indexOf(`[${topic}]`) + topic.length + 2).trim() ?? "";
    const reason = /^not relevant\b[\s:.,-]*(.*)$/i.exec(answer)?.[1];
    if ((reason ?? answer).length < 10)
      problems.push(
        `[${topic}] is not settled: ${question} Ask it, or give the reason it does not apply.`,
      );
  }
  return problems;
}

function checkPlan(plan) {
  const parts = new Map();
  for (const part of plan.split(/^###\s+/m).slice(1)) {
    const [heading, ...rest] = part.split("\n");
    parts.set(heading.trim().toLowerCase(), rest.join("\n").trim());
  }
  const problems = PLAN_PARTS.filter(
    (heading) => (parts.get(heading.toLowerCase()) ?? "").length < 10,
  ).map((heading) => `The plan has no "### ${heading}".`);
  if (parts.has("steps") && !/^\s*1[.)]\s+\S/m.test(parts.get("steps")))
    problems.push('The plan\'s "### Steps" must be a numbered list, in the order of the work.');
  return problems;
}

/** The paths under "## Files": one per line, a folder ends with "/", a new file says "(new)". */
export function plannedFiles(text) {
  return (sectionsOf(text).get("files") ?? "")
    .split("\n")
    .map((line) => /^\s*[-*]\s+`?([^`\s]+)`?(.*)$/.exec(line))
    .filter(Boolean)
    .map(([, file, rest]) => ({ file, isNew: /\(new\)/i.test(rest) }));
}

/** Tests, documents, the Design Lab and generated types follow the work and need no line of their own. */
const FOLLOWS_THE_WORK =
  /(^|\/)__tests__\/|\.(test|spec)\.\w+$|^(e2e|tests|docs)\/|^supabase\/(tests|seed-tests)\/|^src\/design-lab\/|^src\/types\/database\.types\.ts$/;

/** The files that the agreed plan does not name. */
export function outsidePlan(files, planned) {
  return files.filter(
    (file) =>
      !FOLLOWS_THE_WORK.test(file) &&
      !planned.some((entry) =>
        entry.file.endsWith("/") ? file.startsWith(entry.file) : file === entry.file,
      ),
  );
}

const isNarrowFolder = (folder) =>
  /^src\/features\/[^/]+\//.test(folder) || folder.split("/").filter(Boolean).length >= 5;

function checkFiles(planned, types, root) {
  const problems = planned.length === 0 ? ['"Files" must list each file, one per line.'] : [];
  for (const { file, isNew } of planned) {
    const area = developerArea(file);
    if (area?.level === "blocked") problems.push(`${file}: only the owner changes ${area.area}.`);
    if (file.endsWith("/") && !isNarrowFolder(file))
      problems.push(`${file} is too wide; name the files, or one feature's folder.`);
    else if (!isNew && !fs.existsSync(path.join(root, file)))
      problems.push(`${file} does not exist; correct it, or add "(new)" after it.`);
  }
  if (
    isOnlyWording(types) &&
    planned.some(({ file }) => !/^(src\/i18n\/messages|docs)\//.test(file))
  )
    problems.push(
      'The type is "wording", but the files are not only words (src/i18n/messages/). Add the type that fits; it brings its own questions.',
    );
  return problems;
}

// --- who uses a file

const CODE = /^src\/.*\.(ts|tsx)$/;
const TEST_OR_LAB = /(^|\/)__tests__\/|\.test\.\w+$|^src\/design-lab\//;
const IMPORT = /(?:\bfrom\s+|\bimport\s*\(\s*|\bimport\s+)["']([^"']+)["']/g;

function resolveImport(from, target, known) {
  let base;
  if (target.startsWith("@/")) base = `src/${target.slice(2)}`;
  else if (target.startsWith(".")) base = path.posix.join(path.posix.dirname(from), target);
  else return null;
  const candidates = [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`];
  return candidates.find((candidate) => known.has(candidate)) ?? null;
}

/** @returns {Map<string, Set<string>>} for each file, the files that import it (tests and lab left out) */
export function importersOf(root) {
  const files = listFiles(root).filter((file) => CODE.test(file) && !TEST_OR_LAB.test(file));
  const known = new Set(files);
  const importers = new Map(files.map((file) => [file, new Set()]));
  for (const file of files) {
    const text = fs.readFileSync(path.join(root, file), "utf8");
    for (const match of text.matchAll(IMPORT)) {
      const target = resolveImport(file, match[1], known);
      if (target) importers.get(target).add(file);
    }
  }
  return importers;
}

const areaOf = (file) => /^src\/(features|server|components)\/[^/]+(?=\/)/.exec(file)?.[0] ?? file;

/** Files that only show up as the page they belong to. */
const PAGE_FILE = /^src\/app\/.*\/(page|layout|route|loading|error|not-found)\.tsx?$/;

function routeOf(file) {
  const match = /^src\/app\/(.*?)\/?(page|layout|route)\.tsx?$/.exec(file);
  if (!match) return null;
  const route = `/${match[1]
    .split("/")
    .filter((part) => part && part !== "[locale]" && !/^\(.*\)$/.test(part))
    .join("/")}`;
  return match[2] === "layout" ? `${route} and every page below it` : route;
}

/**
 * Everything that uses the planned files: `areas` import them directly (or through a folder's index
 * file), `pages` reach them through any number of steps.
 */
export function usageOf(planned, root, importers = importersOf(root)) {
  const starts = [...importers.keys()].filter((file) =>
    planned.some((entry) =>
      entry.file.endsWith("/") ? file.startsWith(entry.file) : file === entry.file,
    ),
  );
  const own = new Set(starts.map(areaOf).filter((area) => area.startsWith("src/features/")));
  const areas = new Set();
  const direct = [...starts];
  const seenDirect = new Set(starts);
  while (direct.length > 0) {
    for (const user of importers.get(direct.pop())) {
      if (seenDirect.has(user)) continue;
      seenDirect.add(user);
      if (/\/index\.tsx?$/.test(user)) direct.push(user);
      else if (!own.has(areaOf(user)) && !PAGE_FILE.test(user)) areas.add(areaOf(user));
    }
  }
  const pages = new Set(starts.map(routeOf).filter(Boolean));
  const queue = [...starts];
  const seen = new Set(starts);
  while (queue.length > 0) {
    for (const user of importers.get(queue.pop())) {
      if (seen.has(user)) continue;
      seen.add(user);
      queue.push(user);
      const route = routeOf(user);
      if (route) pages.add(route);
    }
  }
  return { areas: [...areas].sort(), pages: [...pages].sort() };
}

/** The lines that belong under "## Used by". */
export function usageLines({ areas, pages }) {
  const shown = pages.length > MOST_PAGES ? [`${pages.length} pages, most of the site`] : pages;
  const lines = [...areas, ...shown].map((name) => `- ${name}`);
  return lines.length > 0 ? lines : ["- Nothing else uses these files."];
}

function checkUsage(section, usage) {
  const named = new Set(section.split("\n").map((line) => line.replace(/`/g, "").trim()));
  const forgotten = usageLines(usage).filter((line) => !named.has(line));
  if (forgotten.length === 0) return [];
  return [
    `"Used by" does not name everything that uses these files. Missing: ${forgotten
      .slice(0, 12)
      .map((line) => line.slice(2))
      .join(
        ", ",
      )}${forgotten.length > 12 ? ", ..." : ""}. For each one, decide whether it may change, and ask when it is not clear.`,
  ];
}

/**
 * @param {string} text  the brief
 * @param {{ root: string, reviewed: boolean, checklistText?: string, usage?: object }} context
 * @returns {string[]} what is still wrong; empty when the developer's yes can be recorded
 */
export function briefProblems(text, { root, reviewed, checklistText, usage }) {
  const sections = sectionsOf(text);
  const types = taskTypes(text);
  const planned = plannedFiles(text);
  const checklist = parseChecklist(
    checklistText ?? fs.readFileSync(path.join(root, CHECKLIST_FILE), "utf8"),
  );
  const problems = [
    ...checkTopics(types, sections.get("questions and answers") ?? "", checklist),
    ...checkPlan(sections.get("plan") ?? ""),
    ...checkFiles(planned, types, root),
    ...checkUsage(sections.get("used by") ?? "", usage ?? usageOf(planned, root)),
  ];
  if (!reviewed && !isOnlyWording(types))
    problems.push(
      "The second reviewer has not read this brief. Run the brief-reviewer agent and wait for its verdict.",
    );
  return problems;
}
