import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { SAMPLE_ELEVATION } from "../../src/features/explore/elevation/sample.ts";
import {
  EXIT,
  checkElevationText,
  parseElevationArgs,
  runElevationCheck,
} from "../lib/elevation-check-core.mjs";
import { repoRoot } from "../lib/core.mjs";

const folder = fs.mkdtempSync(path.join(os.tmpdir(), "findsprop-elevation-"));
afterAll(() => fs.rmSync(folder, { recursive: true, force: true }));

function writeFile(name, content) {
  const full = path.join(folder, name);
  fs.writeFileSync(full, typeof content === "string" ? content : JSON.stringify(content, null, 2));
  return full;
}

const sampleText = JSON.stringify(SAMPLE_ELEVATION, null, 2);

describe("elevation:check arguments", () => {
  it("reads the file and the floors", () => {
    expect(parseElevationArgs(["building.json"])).toEqual({ file: "building.json", floors: null });
    expect(parseElevationArgs(["building.json", "--floors", "4"])).toEqual({
      file: "building.json",
      floors: 4,
    });
    expect(parseElevationArgs(["--floors=12", "building.json"])).toEqual({
      file: "building.json",
      floors: 12,
    });
  });

  it("refuses wrong arguments with a reason", () => {
    expect(parseElevationArgs([]).error).toMatch(/Give the file/);
    expect(parseElevationArgs(["one.json", "two.json"]).error).toMatch(/one file/);
    expect(parseElevationArgs(["one.json", "--floors"]).error).toMatch(/whole number/);
    expect(parseElevationArgs(["one.json", "--floors", "G+3"]).error).toMatch(/whole number/);
    expect(parseElevationArgs(["one.json", "--floors", "0"]).error).toMatch(/from 1 to 60/);
    expect(parseElevationArgs(["one.json", "--loud"]).error).toMatch(/Unknown option/);
  });
});

describe("elevation:check results", () => {
  it("says OK for the sample building and lists the side lengths", () => {
    const result = checkElevationText(sampleText, 3);
    expect(result.code).toBe(EXIT.ok);
    expect(result.lines[0]).toMatch(/^OK \(\d+\.\d KB of 16 KB; checked for G \+ 3\)\.$/);
    expect(result.lines).toContain("Sides of the outline: 1 = 14 m, 2 = 18 m, 3 = 14 m, 4 = 18 m.");
  });

  it("says when the floors were not checked", () => {
    expect(checkElevationText(sampleText).lines[0]).toMatch(/floors not checked: add --floors N/);
  });

  it("reads a file written with a byte-order mark (PowerShell)", () => {
    expect(checkElevationText(`﻿${sampleText}`, 3).code).toBe(EXIT.ok);
  });

  it("lists the problems in the site's own words", () => {
    const wrong = {
      ...SAMPLE_ELEVATION,
      sides: { 1: { bays: [{ width: 3, part: "balconi-frame" }] } },
    };
    const result = checkElevationText(JSON.stringify(wrong));
    expect(result.code).toBe(EXIT.problems);
    expect(result.lines[0]).toBe("NOT OK: 1 problem.");
    expect(result.lines[1]).toMatch(/^- Side 1, bay 1: unknown part “balconi-frame”/);
  });

  it("checks floor rows against the project's G + N", () => {
    // The sample's balcony frame is on floors 1 and 2, so a G + 1 project cannot use it.
    const result = checkElevationText(sampleText, 1);
    expect(result.code).toBe(EXIT.problems);
    expect(result.lines).toContain(
      "- Side 1, bay 2: floor 2 is above the building's top floor (G + 1).",
    );
  });

  it("notes a row of bays that stops short of its side", () => {
    const short = {
      version: 1,
      outline: { shape: "rectangle", width: 12, depth: 15 },
      sides: { 1: { bays: [{ width: 10, part: "window-row" }] } },
    };
    const result = checkElevationText(JSON.stringify(short), 4);
    expect(result.code).toBe(EXIT.ok);
    expect(result.lines).toContain(
      "Note: Side 1: the bays add up to 10 m of the side's 12 m; the last 2 m is drawn as plain wall.",
    );
  });

  it("explains a file it cannot read or text that is not JSON", () => {
    expect(runElevationCheck([path.join(folder, "missing.json")]).code).toBe(EXIT.usage);
    const broken = writeFile("broken.json", '{ "version": 1, }');
    const result = runElevationCheck([broken]);
    expect(result.code).toBe(EXIT.problems);
    expect(result.lines[1]).toMatch(/not valid JSON/);
  });
});

describe("the guide's worked examples", () => {
  const guide = fs.readFileSync(path.join(repoRoot, "docs/explore/elevation-guide.md"), "utf8");
  // A whole description in the guide is a json block with a version; the command line before it names its floors.
  const examples = [...guide.matchAll(/--floors (\d+)`[\s\S]*?```json\n([\s\S]*?)```/g)].filter(
    (match) => match[2]?.includes('"version"'),
  );

  it("has three", () => {
    expect(examples).toHaveLength(3);
  });

  it.each(examples.map((match, index) => [index + 1, Number(match[1]), match[2] ?? ""]))(
    "example %i passes for G + %i",
    (_number, floors, text) => {
      const result = checkElevationText(text, floors);
      expect(result.lines).toEqual(expect.arrayContaining([expect.stringMatching(/^OK /)]));
      expect(result.lines.filter((line) => line.startsWith("Note:"))).toEqual([]);
    },
  );
});

describe("npm run elevation:check", () => {
  it("runs in plain Node and prints OK for the sample", () => {
    const file = writeFile("sample.json", sampleText);
    const run = spawnSync(
      process.execPath,
      [path.join(repoRoot, "scripts/elevation-check.mjs"), file, "--floors", "3"],
      { encoding: "utf8" },
    );
    expect(run.stderr).toBe("");
    expect(run.status).toBe(EXIT.ok);
    expect(run.stdout).toMatch(/^OK /);
  });

  it("exits 1 with the problems for a wrong description", () => {
    const file = writeFile("wrong.json", { version: 2, outline: { shape: "circle" } });
    const run = spawnSync(
      process.execPath,
      [path.join(repoRoot, "scripts/elevation-check.mjs"), file],
      {
        encoding: "utf8",
      },
    );
    expect(run.status).toBe(EXIT.problems);
    expect(run.stdout).toMatch(/^NOT OK: /);
    expect(run.stdout).toMatch(/unknown shape “circle”/);
  });
});
