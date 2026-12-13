# Guide: a floor layout from a builder's floor plan

This guide is for a Claude chat in this repo. The owner attaches a builder's **typical floor plan** (a picture, or a page of the brochure PDF) and names the project. The chat writes the floor's **floor layout**: a JSON text that says where every flat, room, wall, door, window and piece of furniture on that floor is (ADR-247, `docs/adr/247-floors-and-flats-in-3d-from-floor-plans.md`). The same file will drive the live 3D floor in /explore and the Blender room pictures. Nothing in the repo changes, and there is no pull request.

The skill `.claude/skills/floor-from-plan/SKILL.md` runs these steps. Typing `/floor-from-plan` with the plan attached starts it.

Contents:

1. The steps
2. What one layout covers
3. The layout in short
4. Feet, the page and the compass
5. Flats and slots
6. Rooms
7. Walls and openings
8. Furniture
9. Reading a brochure floor plan
10. Working out the scale from the printed labels
11. Why the labels win
12. The check rules
13. Common mistakes
14. The check command and the picture
15. What to give the owner
16. A worked example

## 1. The steps

1. Read this guide, then the lists in the code: `src/features/explore/floorplan/parts.ts`, the fields in `schema.ts` and the rules in `rules.ts`. The code is the truth: if this guide and the code differ, follow the code and say so.
2. Look at the plan. Find the flats, read every printed room size, find the lobby, stairs and lift, and the compass arrow (section 9).
3. Work out the scale from the printed labels (section 10), then write the layout (sections 3 to 8).
4. Save it to a file **outside the repo** (the chat's scratchpad or temp folder) and run `npm run floor:check -- <file> --svg <plan.svg>`. Fix every problem until it says OK (section 14).
5. Look at the picture next to the brochure. Fix what does not match.
6. Give the owner the output in section 15.

Never commit the brochure, the plan picture or the layout. The layout is data for the project; the admin box (a later step) stores it.

## 2. What one layout covers

- **One layout per typical floor.** A brochure usually shows a "typical floor plan" for several floors, and sometimes a different plan for the first floor or the top floor. Write one layout for each different plan, and list the floors each covers in `floors` (0 is the ground floor, 1 the first floor above it, as `project_units.floor_number`).
- **The whole floor:** every flat on it, plus the lobby, the stairs and the lift. If one plan shows two blocks, write a layout for each block.
- **Flats by slot.** Each flat has a **slot** (F1, F2, …, or the letters the brochure uses, such as S1 or T1). The same slot on each floor it covers is linked to that floor's unit later (a later step), so the slot is the flat's position on the floor, not its unit number.

## 3. The layout in short

Plain JSON, at most 64 KB. Fields:

| Field           | What it says                                                                                   |
| --------------- | ---------------------------------------------------------------------------------------------- |
| `version`       | Always `1`.                                                                                    |
| `project`       | The project's name.                                                                            |
| `about`         | Optional: where the layout was read from and anything worth knowing (at most 600 characters).  |
| `floors`        | The floors this layout covers, such as `[2, 3, 4]`.                                            |
| `ceilingHeight` | Optional, feet: 10 when left out.                                                              |
| `doorHeight`    | Optional, feet: 7 when left out.                                                               |
| `pageUp`        | The compass direction the top of the drawing points to (section 4).                            |
| `flats`         | Each flat: `slot`, `type` (`2 BHK`, `2.5 BHK`, `1 RK`, `Studio`), `area` in sq ft (section 5). |
| `rooms`         | Each room: its flat, id, name, printed label, kind and rectangle (section 6).                  |
| `walls`         | Each straight wall: its ends, thickness and openings (section 7).                              |
| `furniture`     | Each piece: kind, room, middle, size, facing and height (section 8).                           |

Kinds come from fixed lists. Names, labels and notes are short plain text (letters, digits, spaces and plain punctuation, no links). A `note` of up to 200 characters is allowed on a flat, a room, a wall, an opening and a piece of furniture: use it for what you guessed.

## 4. Feet, the page and the compass

- **Everything is in feet**, read from the page as it lies: `across` grows to the **right**, `down` grows **down the page**. A point is `[across, down]`. Pick any corner as 0, 0 (negative numbers are fine); the top-left corner of the drawing is easiest.
- **`pageUp`** is the compass direction at the top of the page, from the plan's north arrow: `north`, `north-east`, `east`, `south-east`, `south`, `south-west`, `west` or `north-west`. If the arrow points down the page, the top of the page is `south`. If the plan has no arrow, use the brochure's "east facing" or the site plan, and say it is a guess.
- **Facing** (furniture): which way the front of the piece looks on the page. `0` down the page, `90` to the right, `180` up the page, `270` to the left. A bed's front is its foot; a sofa's front is where you sit; a wardrobe's front is its doors; a counter's front is where you stand. Its `size` is `[width, depth]` before it is turned: a bed 5 ft wide and 6.5 ft long is `[5, 6.5]` whichever way it faces.

## 5. Flats and slots

```json
{ "slot": "F2", "type": "2 BHK", "area": 865, "areaNote": "865 sq ft is the saleable area" }
```

- `area` is the area the brochure states for the flat, as a whole number of sq ft.
- Brochures in Tamil Nadu usually state the **saleable** (super built-up) area. It includes the walls and a share of the lobby, stairs and lift, so the rooms add up to about 70 to 80% of it. Rule 5 then needs an `areaNote` that says which area the brochure states. If the brochure states the carpet area, no note is needed (the rooms should be within 10% of it).

## 6. Rooms

```json
{
  "flat": "F2",
  "id": "f2-kitchen",
  "name": "Kitchen",
  "label": "9'4.5\" x 7'6\"",
  "kind": "kitchen",
  "across": [0.5, 9.7],
  "down": [1.6, 10.1]
}
```

- **`flat`**: the flat's slot, or `null` for the lobby, the stairs, the lift and other common areas. Rooms of kind `common`, `stairs` and `lift` always have `null`.
- **`id`**: lower-case letters, digits and dashes, unique on the floor. Start it with the slot: `f2-kitchen`, `f1-toilet2`.
- **`name`**: as a buyer would say it ("Master bedroom", "Toilet", "Living and dining").
- **`label`**: the size printed on the plan, written as printed: `9'4.5" x 7'6"`, `10' x 12'`, `10'-6" X 11'0"` and `9'4½" × 7'6"` are all read. Leave it out when nothing is printed (a passage, the stairs).
- **`kind`**: `living` (also dining, foyer and passage), `bedroom`, `kitchen`, `toilet`, `balcony`, `utility`, `pooja`, `study`, `common`, `stairs` or `lift`.
- **`across` and `down`**: the room's rectangle, **to the centre lines of its walls**. Next rooms share an edge: the kitchen's right edge is the toilet's left edge, and the wall between them sits on that line.

**An L-shaped room** is one room with `extra` rectangles (up to three). The `label` describes the **main** rectangle (`across` and `down`); the extra parts are the bits the label leaves out. They touch the main rectangle along an edge and do not overlap it.

```json
{
  "flat": "F1",
  "id": "f1-mbed1",
  "name": "Master bedroom",
  "label": "14'0\" x 9'0\"",
  "kind": "bedroom",
  "across": [9.2, 24.0],
  "down": [23.8, 33.0],
  "extra": [{ "across": [24.0, 30.8], "down": [23.8, 28.8] }]
}
```

**A cut-out** is a room inside another room's rectangle, such as a toilet in a bedroom corner, when the bedroom's printed size **includes** the toilet's corner. Name it in the bigger room's `cutouts`: the two may then overlap, the small room must lie inside the big one, and its ground is taken out of the big room's area.

Which to use: measure the printed size against the plan. If the label measures the whole rectangle including the corner, use a cut-out. If the label measures only part of the room, use an L-shape with the label on that part. Most brochures label the main part, so the L-shape is more common.

**`dot`** (optional): where the room's numbered dot sits, `[across, down]`, when the middle of the main rectangle is a bad place for it (on the bed, or in a cut-out). Dots are numbered 1, 2, 3… within each flat, in the order the rooms are listed, so list each flat's rooms in a sensible walking order. Common areas have no dot.

**`cameras`** (optional, for the Blender pictures): up to four `{ "at": [across, down], "lookAt": [across, down], "height": 5 }`. Left out, the Blender script picks a corner that sees most of the room.

## 7. Walls and openings

```json
{
  "from": [30.8, 0.4],
  "to": [30.8, 23.8],
  "thickness": 0.6,
  "openings": [{ "kind": "window", "at": 3.0, "width": 5.0, "sill": 2.5, "height": 4.5 }]
}
```

- A wall runs **straight across or straight down** the page (v1 has no angled or curved walls). Its ends share their `down` number (across the page) or their `across` number (down the page).
- `thickness` in feet: outer walls are usually 0.6 to 0.75 ft (7 to 9 inches), inner walls 0.35 to 0.4 ft (4 to 5 inches).
- `kind`: `wall` (the default, up to the ceiling) or `parapet` with a `height` (a balcony edge, about 3.3 ft; a stair railing). A parapet can only have `open` gaps.
- Draw a wall once. Where a long outer wall passes several rooms, it can be one wall with all their windows.
- **Openings** are measured from the wall's **`from` end**: `at` is how far the opening starts from it, `width` how wide it is.

| Kind         | Fields                                   | Use it for                                                        |
| ------------ | ---------------------------------------- | ----------------------------------------------------------------- |
| `door`       | `at`, `width`, optional `height`         | Every inner door. At least 2 ft wide.                             |
| `main-door`  | `at`, `width`, `flat`, optional `height` | The flat's own front door, from the lobby. One for each flat.     |
| `open`       | `at`, `width`, optional `height`         | An opening with no door (kitchen to dining, an arch).             |
| `glass-door` | `at`, `width`, optional `height`         | A sliding or French door to a balcony.                            |
| `window`     | `at`, `width`, `sill`, `height`          | Windows: `sill` is its bottom above the floor, about 2.5 to 3 ft. |
| `ventilator` | `at`, `width`, `sill`, `height`          | Small high openings in toilets: sill about 5.5 ft, height 1.5 ft. |

A stretch between two rooms with no wall at all is also a way in (an **open side**): leave the wall out there.

## 8. Furniture

```json
{
  "kind": "bed",
  "room": "f2-mbed",
  "at": [26.3, 4.1],
  "size": [5, 6.6],
  "facing": 0,
  "height": 1.8
}
```

- `kind`: `armchair`, `basin`, `bed`, `chair`, `coffee-table`, `counter`, `desk`, `dining-table`, `dressing-table`, `fridge`, `plant`, `pooja-unit`, `rug`, `shoe-rack`, `shower`, `side-table`, `sofa`, `tv-unit`, `wardrobe`, `washer`, `wc`.
- `room`: the id of the room it stands in. `at`: its middle. `size`: `[width, depth]` before turning. `facing`: section 4. `height` in feet (a rug is about 0.05).
- Place what the brochure draws. Where it draws nothing, furnish by the room's kind: a bed, two side tables and a wardrobe in a bedroom; a sofa, a coffee table and a TV unit in the living room; a dining table; counters, a fridge and a sink side in the kitchen; a WC and a basin in a toilet; a washer or a plant on a balcony.
- Keep it to what a buyer expects; small pieces (lamps, cushions) are left to the Blender pictures.

Common sizes in feet (width × depth × height): double bed 5 × 6.6 × 1.8; single bed 3.5 × 6.5 × 1.8; side table 1.5 × 1.5 × 1.8; wardrobe 4 × 2 × 7; 3-seat sofa 6.5 × 2.9 × 2.6; coffee table 2.2 × 3.8 × 1.3; TV unit 5 × 1.3 × 1.6; 4-seat dining table 3 × 4 × 2.5; kitchen counter (length) × 2 × 3; fridge 2.3 × 2.3 × 6; WC 1.4 × 2.2 × 1.3; basin 1.6 × 1.3 × 2.8; washer 2 × 2 × 2.8.

## 9. Reading a brochure floor plan

- **Find the flats.** Each flat has its number or letter (F1, A, S1…), often near its main door, and its type and area in a table or a box.
- **Read every printed size.** Most rooms carry a label such as `KITCHEN 9'4½" X 7'6"`. Write the label exactly as printed. In Indian brochures the sizes are the **clear sizes inside the walls**. The first number is usually across the page, but not always: rule 4 accepts either order.
- **Find the walls:** thick dark lines are outer walls, thin ones inner walls. Doors are gaps with a quarter-circle swing; windows are thin double or triple lines in an outer wall; a balcony edge is a thin line or a railing pattern.
- **Find the main doors:** the doors that open from the lobby or corridor into each flat.
- **Find the lobby, stairs and lift:** the stairs show treads (many parallel lines) and an arrow; the lift is a small square with a cross or "LIFT".
- **Find the compass:** a north arrow, usually in a corner.
- **Ignore** the dimension lines outside the plan unless you need them for the scale, and the furniture the brochure draws only to fill space (use it as a hint for where pieces go).

## 10. Working out the scale from the printed labels

The drawing has no reliable scale bar, so the labels give it.

1. Pick three or four rooms with clear labels and clear walls, ideally of different sizes and in different parts of the plan.
2. For each, measure the room's inside width in pixels on the picture and divide by the printed width in feet: that is pixels per foot. Do the same with the depth.
3. Take the middle value (not the average: one badly drawn room should not move the scale). The BC Crown brochure was about 18.5 px per ft for one flat and about 16.3 px per ft for the other part of the page, read separately.
4. Read every wall's position in pixels, divide by the scale, and round to a tenth of a foot.
5. Then **adjust the walls to the labels** (section 11): the scale gets you close, the labels decide.

If one flat's rooms fit a different scale from the rest, the page may have been squeezed: work out a scale for each part.

## 11. Why the labels win

Brochure drawings are **not exactly to scale**. In the BC Crown trial, the F2 kitchen measured about 8'2" × 8' on the drawing, but its label says 9'4.5" × 7'6". The printed sizes are what the builder sells and what a buyer will check, so the layout follows them:

- **Rule 4** compares each labelled room's size **inside its walls** with its label: the rectangle to the centre lines, less half the thickness of the wall on each side (an open side takes nothing off). Each side must be within **0.75 ft** of the label, either way round.
- When a room fails, **move its walls** until it fits. Moving one wall also changes the next room, so fix rooms in a sweep across the plan and run the check again.
- When two labels cannot both fit (the BC Crown F1 toilets), choose the arrangement closest to the drawing that fits every label, and say what you chose in a `note`.
- Never change a label to fit the drawing.

## 12. The check rules

`checkFloorLayout` (the check command now; the admin box and the server later) checks the fields first, and then these rules, from plan section 5:

1. **Openings fit their walls.** Every opening lies inside its wall; openings on one wall do not overlap; doors, main doors, glass doors and open sides are at least 2 ft wide; windows and ventilators end below the ceiling. A parapet needs a height and only has open gaps; a full wall has no height. Walls run straight across or down.
2. **Rooms don't overlap,** apart from a declared cut-out (which must lie inside its room). An L-shaped room's parts touch and do not overlap.
3. **A way into every room.** Each room has a door, main door, glass door or open gap on one of its edges, sharing at least 2 ft of it (or the door's whole width), or an **open side**: a wall-free stretch of at least 2 ft shared with another room (its own other part, or nothing, does not count). Every flat has **exactly one** main door, on a wall of one of its own rooms.
4. **The label wins.** Each labelled room's size inside its walls is within 0.75 ft of its label, either way round (section 11). An L-shaped room's label is checked against its main rectangle.
5. **Room area against the stated area.** Each flat's rooms (to the wall centre lines, less cut-outs) add up to within 10% of its stated `area`. Less than that needs an `areaNote` saying why. **More than 10% over is always a problem**, note or not: the rooms cannot be bigger than the flat.
6. **Furniture, dots and cameras in their rooms.** Each piece stands inside its room (less any cut-outs), reaching at most 0.1 ft into a wall. In front of every door and opening, 1.5 ft out on each side of the wall, the furniture there must leave at least 2 ft of the opening free (or all of it, if it is narrower). Rugs and other pieces 0.1 ft high or less may run under a doorway. No piece reaches the ceiling. Each dot and camera stands inside its room.
7. **Names exist and are listed once.** Every slot a room or main door names is in `flats`; every room a piece of furniture or a cut-out names exists; slots, room ids and floors are each listed once; every flat has rooms; common areas have no flat.

The problems are plain sentences that name the room, wall or piece ("Wall 4 (9.2, 23.8 → 30.8, 23.8), opening 1 (door): …"). Walls, openings and furniture are numbered from 1 in the order they are listed.

## 13. Common mistakes

- **Rectangles to the inside faces instead of the wall centre lines.** Rooms then leave a gap between them where the wall is, and every label looks 0.2 to 0.6 ft too small.
- **A wall drawn twice,** once for each room. Draw the wall between two rooms once.
- **Measuring an opening from the wrong end.** `at` counts from the wall's `from` point, whichever way the wall was written.
- **A door straddling two rooms** (half into the living room, half into the balcony). Check the door's span against the rooms on both sides.
- **Furniture against the centre line.** A wardrobe "against the wall" stands at the wall's **face**: half the wall's thickness in from the centre line.
- **Width and depth swapped** in `size` after turning. `size` is before turning; `facing` turns it.
- **An L-shape written as two rooms with the same id.** Use one room with `extra`.
- **A missing main door,** or an inner door marked as the main door.
- **Common areas given a flat,** or a flat's rooms left with `null`.
- **`pageUp` read from the brochure's text** ("east facing" describes the main door or the road, not the top of the page).

## 14. The check command and the picture

```
npm run floor:check -- <file> --svg <plan.svg>
```

- **OK** prints the size, the project and floors, the direction of the page, each flat's room area against its stated area (with its area note), the counts, and the rooms with no label (which rule 4 cannot check).
- **NOT OK** prints each problem on its own line. Fix them all; fixing the first few often clears the rest.
- **`--svg`** draws the plan: rooms coloured by kind with their names, labels and ids, walls, doors in brown, main doors in red, glass doors in blue, windows as thin blue lines, open sides dashed, furniture outlines, each flat's slot and the teal numbered dots. It is drawn even when there are problems with the rules (not when the fields themselves are wrong), so you can see where they are.
- Put the picture next to the brochure and compare: rooms in the right places, doors on the right walls, the main doors on the lobby, windows on the outside walls, the dots where a buyer would tap.

## 15. What to give the owner

1. **The layout JSON**, in one code block, ready to paste (the admin box comes in a later step).
2. **The `floor:check` result**, exactly as printed.
3. **The SVG plan**: its path, or the picture itself if the chat can show it.
4. **What I guessed**: each wall, door, size or piece of furniture that is not clear on the plan, the scale used, the direction of the page, which area the brochure states, and every place where the labels and the drawing disagreed and what you chose.
5. **Questions**, in bold, only for what the owner must decide (for example, which flats are on which floors).

## 16. A worked example

The full BC Crown first floor (two flats, the lobby, stairs and lift, with furniture) is `src/features/explore/floorplan/sample.ts`. Its comment lists what was changed from the trial so that it passes every rule.

A small complete layout: one 1 RK flat above a lobby. It passes the check (the tests run it):

```json
{
  "version": 1,
  "project": "Example Towers",
  "floors": [1, 2, 3],
  "pageUp": "north",
  "flats": [{ "slot": "F1", "type": "1 RK", "area": 125 }],
  "rooms": [
    {
      "flat": "F1",
      "id": "f1-room",
      "name": "Room",
      "label": "11'6\" x 9'6\"",
      "kind": "living",
      "across": [0, 12],
      "down": [0, 10]
    },
    {
      "flat": null,
      "id": "lobby",
      "name": "Lobby",
      "kind": "common",
      "across": [0, 12],
      "down": [10, 14]
    }
  ],
  "walls": [
    {
      "from": [0, 0],
      "to": [12, 0],
      "thickness": 0.5,
      "openings": [{ "kind": "window", "at": 4, "width": 4, "sill": 3, "height": 4 }]
    },
    { "from": [12, 0], "to": [12, 14], "thickness": 0.5 },
    { "from": [0, 14], "to": [12, 14], "thickness": 0.5 },
    { "from": [0, 0], "to": [0, 14], "thickness": 0.5 },
    {
      "from": [0, 10],
      "to": [12, 10],
      "thickness": 0.5,
      "openings": [{ "kind": "main-door", "flat": "F1", "at": 4, "width": 3.5 }]
    }
  ],
  "furniture": [
    { "kind": "bed", "room": "f1-room", "at": [3, 4], "size": [4, 6.5], "facing": 0, "height": 1.8 }
  ]
}
```

The room is 12 × 10 ft to the wall centre lines, so 11.5 × 9.5 ft inside its 0.5 ft walls, matching its label. Its 120 sq ft is within 10% of the stated 125 sq ft. The bed's foot faces down the page, and it stands half a foot clear of the top wall.
