// Checks a building description for the 3D view (ADR-237) with the same rules as the site, and prints "OK" or the
// problems in plain words. Text only: no browser, no site. How to write one: docs/explore/elevation-guide.md.
// Usage: npm run elevation:check -- <file> [--floors N]
//
// The rules are TypeScript (src/features/explore/elevation/schema.ts). Node runs them as they are (it strips the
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

const { runElevationCheck } = await import("./lib/elevation-check-core.mjs");
const { code, lines } = runElevationCheck(process.argv.slice(2));
process.stdout.write(`${lines.join("\n")}\n`);
process.exitCode = code;
