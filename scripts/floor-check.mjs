// Checks a floor layout (ADR-247) with the same rules as the site will use, and prints "OK" with each flat's room area,
// or the problems in plain words; with --svg it also draws the plan. No browser, no site. Guide: docs/explore/floor-layout-guide.md.
// Usage: npm run floor:check -- <file> [--svg out.svg]
//
// The rules are TypeScript (src/features/explore/floorplan/schema.ts and rules.ts). Node runs them as they are (it strips the
// types); the hook below only lets their imports leave out the ".ts" ending, as the app's own code does.
import { registerHooks } from "node:module";

const RELATIVE = /^\.\.?\//;
const HAS_ENDING = /\.[cm]?[jt]sx?$/;

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (
      RELATIVE.test(specifier) &&
      !HAS_ENDING.test(specifier) &&
      context.parentURL?.endsWith(".ts")
    )
      return nextResolve(`${specifier}.ts`, context);
    return nextResolve(specifier, context);
  },
  // The app's TypeScript is all ES modules; saying so up front saves Node a guess and a warning.
  load(url, context, nextLoad) {
    if (url.startsWith("file:") && url.endsWith(".ts"))
      return nextLoad(url, { ...context, format: "module-typescript" });
    return nextLoad(url, context);
  },
});

const { runFloorCheck } = await import("./lib/floor-check-core.mjs");
const { code, lines } = runFloorCheck(process.argv.slice(2));
process.stdout.write(`${lines.join("\n")}\n`);
process.exitCode = code;
