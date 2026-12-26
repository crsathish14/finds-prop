// What a developer (anyone but the owner) may change (owner decision, 26 Dec 2026).
// One list, read by the Claude Code hook (.claude/hooks/guard-developer.mjs) and by CI (check-pr.mjs).
// A path ending in "/" covers the whole folder; a regular expression is tested on the whole path.

/** Only the owner's account can merge, and only its work skips these rules. */
export const OWNER_LOGIN = "crsathish14";

/** Never built for a developer. */
const BLOCKED = [
  {
    area: "sign-in",
    paths: [
      "src/features/auth/",
      "src/features/staff-auth/",
      "src/features/login-wall/",
      "src/server/auth/",
      "src/server/supabase/", // the session and service-role database clients
      "src/server/sms/", // sends the sign-in codes
      "src/app/auth/",
      "src/app/api/auth/",
      "src/app/[locale]/(auth)/",
      "src/app/[locale]/(quiet)/admin/login/",
      "src/proxy.ts",
      "src/lib/session-ended.ts",
      "src/types/staff-sign-in.ts",
      "src/components/domain/session-ended-alert.tsx",
      "src/components/domain/sign-in-address.tsx",
      "src/components/patterns/otp-input.tsx",
      "src/features/ai-chat/tools/require-sign-in.ts",
      "src/features/site/sign-in-link.client.tsx",
    ],
  },
  {
    area: "packages",
    paths: ["package.json", "package-lock.json", ".npmrc", ".nvmrc"],
  },
  {
    area: "project settings",
    paths: [
      ".github/",
      ".claude/",
      "scripts/",
      "docs/engineering/",
      /(^|\/)AGENTS\.md$/,
      /^[^/]+\.config\.(ts|mts|mjs|js)$/,
      /^\.(mcp\.json|gitleaks\.toml|gitignore|gitattributes|editorconfig|prettierrc\.json|prettierignore|env\.example)$/,
      "CONTRIBUTING.md",
      "lefthook.yml",
      "knip.json",
      "tsconfig.json",
      "components.json",
      "vercel.json",
      "supabase/config.toml",
      "src/server/env.ts",
      "src/lib/public-env.ts",
    ],
  },
];

/** Built for a developer, with a warning to the owner in the pull request. */
const WARNED = [
  { area: "database", paths: ["supabase/"] },
  { area: "payments", paths: [/^src\/.*(payment|billing|invoice|checkout)/i] },
  {
    area: "legal text",
    paths: [
      "src/features/legal/",
      "src/lib/legal-markdown/",
      "src/features/analytics/consent.ts",
      /^src\/features\/site-content\/legal-/,
      /^src\/components\/domain\/legal-/,
    ],
  },
];

function matches(file, pattern) {
  if (pattern instanceof RegExp) return pattern.test(file);
  return pattern.endsWith("/") ? file.startsWith(pattern) : file === pattern;
}

function areaIn(list, file) {
  return list.find((entry) => entry.paths.some((pattern) => matches(file, pattern)))?.area ?? null;
}

/** @returns {{ level: "blocked"|"warned", area: string } | null} */
export function developerArea(file) {
  const blocked = areaIn(BLOCKED, file);
  if (blocked) return { level: "blocked", area: blocked };
  const warned = areaIn(WARNED, file);
  return warned ? { level: "warned", area: warned } : null;
}

/** The files of a change, grouped: `{ blocked: Map<area, files>, warned: Map<area, files> }`. */
export function groupByArea(files) {
  const groups = { blocked: new Map(), warned: new Map() };
  for (const file of files) {
    const found = developerArea(file);
    if (!found) continue;
    const group = groups[found.level];
    group.set(found.area, [...(group.get(found.area) ?? []), file]);
  }
  return groups;
}
