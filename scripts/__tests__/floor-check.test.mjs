import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { SAMPLE_FLOOR_LAYOUT } from "../../src/features/explore/floorplan/sample.ts";
import { EXIT, checkFloorText, parseFloorArgs, runFloorCheck } from "../lib/floor-check-core.mjs";
import { repoRoot } from "../lib/core.mjs";

const folder = fs.mkdtempSync(path.join(os.tmpdir(), "findsprop-floor-"));
afterAll(() => fs.rmSync(folder, { recursive: true, force: true }));

function writeFile(name, content) {
  const full = path.join(folder, name);
  fs.writeFileSync(full, typeof content === "string" ? content : JSON.stringify(content, null, 2));
  return full;
}

const sampleText = JSON.stringify(SAMPLE_FLOOR_LAYOUT, null, 2);

/** The sample with two rooms pushed into each other. */
function overlapping() {
  const copy = JSON.parse(sampleText);
  const lobby = copy.rooms.find((room) => room.id === "lobby");
  lobby.across = [5.0, 9.2];
  return JSON.stringify(copy);
}

describe("floor:check arguments", () => {
  it("reads the file and where to draw the plan", () => {
    expect(parseFloorArgs(["floor.json"])).toEqual({ file: "floor.json", svg: null });
    expect(parseFloorArgs(["floor.json", "--svg", "plan.svg"])).toEqual({
      file: "floor.json",
      svg: "plan.svg",
    });
    expect(parseFloorArgs(["--svg=plan.SVG", "floor.json"])).toEqual({
      file: "floor.json",
      svg: "plan.SVG",
    });
  });

  it("refuses wrong arguments with a reason", () => {
    expect(parseFloorArgs([]).error).toMatch(/Give the file/);
    expect(parseFloorArgs(["one.json", "two.json"]).error).toMatch(/one file/);
    expect(parseFloorArgs(["one.json", "--svg"]).error).toMatch(/file to draw the plan to/);
    expect(parseFloorArgs(["one.json", "--svg", "plan.png"]).error).toMatch(/ending in \.svg/);
    expect(parseFloorArgs(["one.json", "--loud"]).error).toMatch(/Unknown option/);
    expect(parseFloorArgs(["--help"])).toEqual({ help: true });
  });
});

describe("floor:check results", () => {
  it("says OK for the sample with each flat's room area against its stated area", () => {
    const result = checkFloorText(sampleText);
    expect(result.code).toBe(EXIT.ok);
    expect(result.lines[0]).toMatch(
      /^OK \(\d+\.\d KB of 64 KB; BC Crown, floor 1; top of the page: south\)\.$/,
    );
    expect(result.lines[1]).toBe(
      "F2 (2 BHK): rooms 660 sq ft of the stated 865 sq ft (76%). Area note: 865 sq ft is the brochure's saleable area, taken to include the walls and a share of the lobby, stairs and lift.",
    );
    expect(result.lines[2]).toMatch(
      /^F1 \(3 BHK\): rooms 838 sq ft of the stated 1095 sq ft \(77%\)\./,
    );
    expect(result.lines).toContain(
      "Rooms: 21 (9 in F2, 9 in F1, 3 common); 41 walls; 50 pieces of furniture; 18 numbered dots.",
    );
    expect(result.lines).toContain("Not size-checked (no printed label): f2-passage, stairs.");
  });

  it("reads a file written with a byte-order mark (PowerShell)", () => {
    expect(checkFloorText(`﻿${sampleText}`).code).toBe(EXIT.ok);
  });

  it("lists the problems in the site's own words", () => {
    const result = checkFloorText(overlapping());
    expect(result.code).toBe(EXIT.problems);
    expect(result.lines[0]).toMatch(/^NOT OK: \d+ problems?\.$/);
    expect(result.lines).toContain(
      "- Rooms “lobby” and “stairs” overlap (across 5 to 5.7, down 19.4 to 32.6). Move a wall; or, if one sits inside the other's corner and the other's label includes it, name it in the other's “cutouts”.",
    );
  });

  it("draws the plan when asked, even for a layout that breaks a rule", () => {
    const written = new Map();
    const save = (file, content) => written.set(file, content);
    const good = runFloorCheck(["floor.json", "--svg", "plan.svg"], () => sampleText, save);
    expect(good.code).toBe(EXIT.ok);
    expect(good.lines.at(-1)).toBe("Plan drawn to plan.svg.");
    expect(written.get("plan.svg")).toMatch(/^<svg /);
    const wrong = runFloorCheck(["floor.json", "--svg", "wrong.svg"], overlapping, save);
    expect(wrong.code).toBe(EXIT.problems);
    expect(wrong.lines.at(-1)).toBe("Plan drawn to wrong.svg, problems and all.");
    const broken = runFloorCheck(["floor.json", "--svg", "none.svg"], () => '{"version":1}', save);
    expect(broken.lines.at(-1)).toBe("No plan drawn: fix the problems with the fields first.");
    expect(written.has("none.svg")).toBe(false);
  });

  it("explains a file it cannot read or text that is not JSON", () => {
    expect(runFloorCheck([path.join(folder, "missing.json")]).code).toBe(EXIT.usage);
    const broken = writeFile("broken.json", '{ "version": 1, }');
    const result = runFloorCheck([broken]);
    expect(result.code).toBe(EXIT.problems);
    expect(result.lines[1]).toMatch(/not valid JSON/);
  });
});

describe("the guide's worked example", () => {
  const guide = fs.readFileSync(path.join(repoRoot, "docs/explore/floor-layout-guide.md"), "utf8");
  // A whole layout in the guide is a json block with a version.
  const examples = [...guide.matchAll(/```json\n([\s\S]*?)```/g)]
    .map((match) => match[1] ?? "")
    .filter((text) => text.includes('"version"'));

  it("has one, and it passes", () => {
    expect(examples).toHaveLength(1);
    const result = checkFloorText(examples[0] ?? "");
    expect(result.lines[0]).toMatch(/^OK /);
    expect(result.lines[1]).toBe("F1 (1 RK): rooms 120 sq ft of the stated 125 sq ft (96%).");
  });
});

describe("npm run floor:check", () => {
  it("runs in plain Node, prints OK for the sample and draws the plan", () => {
    const file = writeFile("sample.json", sampleText);
    const plan = path.join(folder, "plan.svg");
    const run = spawnSync(
      process.execPath,
      [path.join(repoRoot, "scripts/floor-check.mjs"), file, "--svg", plan],
      { encoding: "utf8" },
    );
    expect(run.stderr).toBe("");
    expect(run.status).toBe(EXIT.ok);
    expect(run.stdout).toMatch(/^OK /);
    expect(fs.readFileSync(plan, "utf8")).toMatch(/^<svg /);
  });

  it("exits 1 with the problems for a wrong layout", () => {
    const file = writeFile("wrong.json", { version: 1, project: "X", floors: [1], pageUp: "up" });
    const run = spawnSync(
      process.execPath,
      [path.join(repoRoot, "scripts/floor-check.mjs"), file],
      {
        encoding: "utf8",
      },
    );
    expect(run.status).toBe(EXIT.problems);
    expect(run.stdout).toMatch(/^NOT OK: /);
    expect(run.stdout).toMatch(/“up” is not allowed for “pageUp”/);
  });
});
