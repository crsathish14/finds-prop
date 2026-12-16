import { describe, expect, it } from "vitest";
import { roomDots } from "../floorplan/layout";
import { SAMPLE_FLOOR_LAYOUT } from "../floorplan/sample";
import { checkFloorLayout, type FloorLayout } from "../floorplan/schema";
import { floorLayoutSvg } from "../floorplan/svg";

function sampleLayout(): FloorLayout {
  const result = checkFloorLayout(SAMPLE_FLOOR_LAYOUT);
  if (!result.ok) throw new Error(result.problems.join("\n"));
  return result.layout;
}

describe("the check picture of a floor layout", () => {
  const layout = sampleLayout();
  const svg = floorLayoutSvg(layout);

  it("is one whole SVG with a title naming the project, the floors and the compass", () => {
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
    expect(svg.trimEnd().endsWith("</svg>")).toBe(true);
    expect(svg).toContain("<title>BC Crown · floor 1 · top of the page: south</title>");
    expect(svg).toContain("F2: 2 BHK, 865 sq ft · F1: 3 BHK, 1095 sq ft");
  });

  it("writes every room's name and id, and every label (quotes made safe)", () => {
    for (const room of layout.rooms) {
      expect(svg).toContain(`>${room.id}</text>`);
      if (room.label)
        expect(svg).toContain(room.label.replace(/'/g, "&#39;").replace(/"/g, "&quot;"));
    }
    expect(svg).toContain(">Master bedroom</text>");
  });

  it("draws one numbered dot for each flat room", () => {
    expect(svg.match(/<circle /g)).toHaveLength(roomDots(layout).length);
  });

  it("marks each main door in red and each glass door in blue", () => {
    expect(svg.match(/stroke="crimson"/g)).toHaveLength(2);
    expect(svg.match(/stroke="deepskyblue"/g)).toHaveLength(2);
  });

  it("draws an L-shaped room as both its rectangles", () => {
    // F1's first master bedroom: its main part and the part above its toilet, both in the bedroom colour.
    expect(svg).toContain('<rect x="322" y="600" width="296" height="184" fill="lavender"/>');
    expect(svg).toContain('<rect x="618" y="600" width="136" height="100" fill="lavender"/>');
  });

  it("keeps names from making markup", () => {
    const named = { ...layout, project: "A & B <Towers>" };
    expect(floorLayoutSvg(named)).toContain("A &amp; B &lt;Towers&gt;");
  });
});
