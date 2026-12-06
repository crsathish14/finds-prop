# Guide: a building description from an elevation picture

This guide is for a Claude chat in this repo. The owner attaches a builder's elevation picture (or a 3D render, a photo, a floor plan or a brochure) and names a project. The chat writes the project's **building description**: a short JSON text that says how the project's building looks, using only the shared parts the 3D view can draw (ADR-237, `docs/adr/237-building-descriptions-for-the-3d-view.md`). The admin pastes it into the project's **3D building** box. Nothing in the repo changes, and there is no pull request, unless the building needs a part that does not exist yet.

The skill `.claude/skills/elevation-from-picture/SKILL.md` runs these steps. Typing `/elevation-from-picture` with the picture attached starts it.

Contents:

1. The steps
2. Which projects
3. The description in short
4. The outline and its sides
5. The parts of a side
6. Ground, top, compound and colours
7. Reading the inputs
8. Counting floors and finding stilts
9. Numbering the sides and splitting them into bays
10. Measuring
11. Choosing colours
12. What to simplify
13. When to suggest a new part
14. The check command
15. What to give the owner
16. Worked examples

## 1. The steps

1. Read this guide, then the parts list in the code: `src/features/explore/elevation/parts.ts` and the rules in `src/features/explore/elevation/schema.ts`. The code is the truth: if this guide and the code differ, follow the code and say so.
2. Look at every picture the owner gave. Find the front, count the floors, number the sides and note the main features (section 7 to 9).
3. Write the description (sections 3 to 6, 10 and 11). Simplify what the parts cannot show (section 12). If a big feature has no matching part, suggest a new part (section 13).
4. Save it to a file **outside the repo** (the chat's scratchpad or temp folder) and run `npm run elevation:check -- <file> --floors N`, with N from the project's G + N. Fix every problem until it says OK.
5. Give the owner the output in section 15.

Never commit the picture, the brochure or the description. The picture stays with the owner (decision D7), and the description is data on the project row.

## 2. Which projects

- **Only an apartment, a flat or an office project** (decision D1). For a villa, an individual house, a row house or a plot, stop and tell the owner that villas are left out for now.
- **One description per project** (D3). Every tower of the project uses it. If the towers look different, describe the main one (the one in the brochure's main picture) and say so.
- **The height is not in the description** (D2). It comes from the project's own floors box (G + N): the ground floor is drawn 4 m high and each floor above it 3.2 m. A wing may only stop lower than the building.

## 3. The description in short

Plain JSON, at most 16 KB. Every field is optional except `version` and `outline`.

| Field      | What it says                                                                                              |
| ---------- | --------------------------------------------------------------------------------------------------------- |
| `version`  | Always `1`.                                                                                               |
| `outline`  | The building's shape seen from above, in metres (section 4).                                              |
| `sides`    | For each numbered side: its bays from left to right, and rows for particular floors (section 5).          |
| `wings`    | Parts of the outline that stop some floors lower: a set-back top floor or a stepped building (section 4). |
| `ground`   | Stilts, parking and lobby (section 6).                                                                    |
| `top`      | The roof edge, terrace planters and the head room (section 6).                                            |
| `compound` | The compound wall and the gate (section 6).                                                               |
| `colours`  | The four colour roles: body, trim, accent and wood (section 6 and 11).                                    |

A side the description leaves out is drawn as plain wall with a window every 3.2 m on each floor. So describe the sides the pictures show, and leave out the others.

Every text value comes from a fixed list and every number is metres. Nothing else is allowed: no colour codes, no links, no picture addresses, no comments. JSON has no comments, so put your notes in the "what I simplified" list instead.

## 4. The outline and its sides

Measures start at the **front-left corner** of the building, seen from the road: `across` runs to the right along the front, `back` runs away from the road. Sides are numbered from the front, going round the building **anticlockwise seen from above** with the front at the bottom: the front, then the right side, the back and the left side.

| Shape         | Fields                                                                                                            | Use it for                                  |
| ------------- | ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| `rectangle`   | `width` (along the front), `depth`                                                                                | Most buildings.                             |
| `L`           | `width`, `depth`, `cutWidth`, `cutDepth`, `cut`: `back-right` (default), `back-left`, `front-right`, `front-left` | A rectangle with one corner taken away.     |
| `U`           | `width`, `depth`, `cutWidth`, `cutDepth`, `open`: `back` (default) or `front`                                     | Two arms with an open court in the middle.  |
| `T`           | `width`, `depth`, `stemWidth`, `barDepth`, `bar`: `front` (default) or `back`                                     | A wide bar with a narrower block behind it. |
| `courtyard`   | `width`, `depth`, `courtWidth`, `courtDepth`                                                                      | A closed court in the middle.               |
| `cut-corners` | `width`, `depth`, `cut` (how far each corner is cut back)                                                         | All four corners cut at 45 degrees.         |
| `points`      | `points`: `[across, back]` or `[across, back, bend]` for each corner, 3 to 24                                     | Anything the shapes above cannot make.      |

Sizes are 3 to 120 m. An L's cut, a U's opening and a T's stem leave at least 1 m of building; a courtyard leaves at least 2 m on each side.

**Side numbers of each shape.** The check command prints every side's length, so you can match them against this list.

- `rectangle`: 1 front, 2 right, 3 back, 4 left.
- `L` with the `back-right` cut: 1 front, 2 right (the front part), 3 the cut's wall facing the back, 4 the cut's wall facing right, 5 back (the left part), 6 left.
- `L` with the `back-left` cut: 1 front, 2 right, 3 back (the right part), 4 the cut's wall facing left, 5 the cut's wall facing the back, 6 left (the front part).
- `L` with the `front-right` cut: 1 front (the left part), 2 the cut's wall facing right, 3 the cut's wall facing the front, 4 right (the back part), 5 back, 6 left.
- `L` with the `front-left` cut: 1 front (the right part), 2 right, 3 back, 4 left (the back part), 5 the cut's wall facing the front, 6 the cut's wall facing left.
- `U` open at the back: 1 front, 2 right, 3 back of the right arm, 4 the right arm's inner wall, 5 the bottom of the opening (facing the back), 6 the left arm's inner wall, 7 back of the left arm, 8 left.
- `U` open at the front: 1 front of the left arm, 2 the left arm's inner wall, 3 the bottom of the opening (facing the front), 4 the right arm's inner wall, 5 front of the right arm, 6 right, 7 back, 8 left.
- `T` with the bar at the front: 1 front, 2 right end of the bar, 3 back of the bar (right of the stem), 4 right side of the stem, 5 back of the stem, 6 left side of the stem, 7 back of the bar (left of the stem), 8 left end of the bar.
- `T` with the bar at the back: 1 front of the stem, 2 right side of the stem, 3 front of the bar (right part), 4 right end of the bar, 5 back, 6 left end of the bar, 7 front of the bar (left part), 8 left side of the stem.
- `courtyard`: 1 to 4 the outside (front, right, back, left), then the court's walls seen from inside the court: 5 its front wall, 6 its left wall, 7 its back wall, 8 its right wall.
- `cut-corners`: 1 front, 2 front-right corner, 3 right, 4 back-right corner, 5 back, 6 back-left corner, 7 left, 8 front-left corner. A corner side is `cut` × 1.41 long.
- `points`: side 1 runs from point 1 to point 2, side 2 from point 2 to point 3, and so on; the last side closes back to point 1. Start at the front-left corner and go right along the front. A third number `bend` bows that side outwards by that many metres at its middle (inwards when negative), at most a quarter of its length, for a gently curved wall.

**Balconies are not part of the outline.** Draw the outline along the main walls. A balcony, a box or a frame that sticks out is a part with `sticksOut` (section 5). Ignore notches and steps of less than 1 m.

**Wings.** `{ "across": [from, to], "back": [from, to], "floorsLower": N }` takes a rectangle of the outline (in the same measures) and stops it N floors lower than the building. Use it for a set-back top floor (`floorsLower: 1` over the part that is set back) or a lower block. The roof edge follows it down, and no bay is drawn on a wall above it. At most 8 wings.

## 5. The parts of a side

A side is `{ "bays": [...], "floors": { "3": [...], "top": [...] } }`.

- **`bays`** run from left to right as seen by someone standing outside, facing that side. Each bay is one part with a `width` in metres. The bays of a row cover every floor above the ground floor and must add up to the side's length (the check allows 0.25 m over; a row that is shorter leaves plain wall at its right end, and the check notes it).
- **`floors`** holds rows that replace the bays on one floor: `"1"` is the first floor above the ground floor, `"top"` is always the top floor whatever G + N is. Prefer `"top"` to a number for the top floor, so the description still fits if the project's floors change. A floor's own row comes first, then `"top"`, then `bays`.
- The ground floor is never in a row: it is `ground` (section 6).

Every bay can have:

| Field    | Meaning                                                                                                                                                         |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `part`   | One of the parts below.                                                                                                                                         |
| `width`  | 0.3 to 120 m along the side.                                                                                                                                    |
| `floors` | Only on these floors, for example `[1, 2]` or `[1, "top"]`. On the other floors the bay is plain wall in the body colour. Not allowed inside a floor's own row. |
| `colour` | The wall colour behind the part, when it is not the body colour. For a `band` or a `screen` it is the part's own colour.                                        |

The parts (defaults in brackets):

| Part            | What it draws                                                                                                                                                                                                      | Its own fields                                                                                                                                                                                              | Use it for                                                                                                                                        |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `wall`          | Plain wall.                                                                                                                                                                                                        | none                                                                                                                                                                                                        | Blank wall, gaps between parts, a different wall colour with `colour`.                                                                            |
| `band`          | A strip in its own colour (trim) the full height of each floor, standing out from the wall.                                                                                                                        | `sticksOut` 0 to 1 m (0.15)                                                                                                                                                                                 | Vertical bands, fins wider than about 0.3 m, a white edge frame, a coloured stripe.                                                               |
| `boards`        | Wood-look boards over the bay, with an optional window in the middle.                                                                                                                                              | `material` a colour (the wood colour), `direction` `horizontal` (default) or `vertical`, `window` `none` (default), `plain` or `framed` (frame in the accent colour), `wallLights` true/false               | Wood or wood-look cladding strips (HPL, louvres seen flat), with or without small windows.                                                        |
| `window`        | One window in the middle of the bay, made narrower if the bay is too small.                                                                                                                                        | `size` `small` 1.2 × 1.2 m, `medium` 1.5 × 1.4 m (default), `large` 2.1 × 1.6 m, `tall` 1.8 × 2.4 m; `frame` a colour (no frame: a sill in the trim colour); `sunshade` true/false; `wallLights` true/false | A single column of windows. A window 1.4 m or wider gets a middle bar. `sunshade` is the chajja: a thin slab above the window in the trim colour. |
| `window-row`    | Windows spread evenly along the bay: the bay width divided by `every`, rounded.                                                                                                                                    | `every` 1.2 to 12 m (3.2), `size`, `frame`, `sunshade` as for `window`                                                                                                                                      | A long wall with repeated windows. No wall lights.                                                                                                |
| `balcony`       | French windows (two when the bay is about 4.6 m or wider), a floor slab and a railing.                                                                                                                             | `sticksOut` 0 to 3 m (1.2; **0 means a recessed balcony**, cut into the wall with a lip and a head beam); `railing` `glass` (default), `bars` or `solid`                                                    | Ordinary balconies, sticking out or recessed (sit-outs, utility balconies).                                                                       |
| `balcony-frame` | A thick frame (0.3 m bars, accent colour) round the bay over all its floors that touch, with a trim-coloured back wall, two french windows and railings on each floor, and an optional screen panel in the middle. | `sticksOut` 0.6 to 3 m (1.5), `railing`, `frameColour` (accent), `screen` a pattern, `screenColour` (trim)                                                                                                  | The "picture frame" balconies of many Chennai fronts. Give `floors` so the frame covers just those floors.                                        |
| `box`           | A box sticking out over the bay, with a window on each floor. A wood box is accent-coloured with wood boards on its face.                                                                                          | `material` a colour (the wood colour), `sticksOut` 0.3 to 3 m (1), `window` `framed` (default), `plain` or `none`                                                                                           | Bay windows, wood-clad boxes, projecting rooms. Floors that touch make one tall box.                                                              |
| `screen`        | A flat pattern panel standing 0.15 m off the wall, in its own colour (trim).                                                                                                                                       | `pattern` (required): `tree`, `leaves`, `lines`, `dots`                                                                                                                                                     | Jali or CNC screens, decorative panels, perforated cladding.                                                                                      |

Screen patterns are drawn by the app's own code, never cut from a builder's picture: pick the nearest of the four.

## 6. Ground, top, compound and colours

| Field                  | Default   | Meaning                                                                                                                                                             |
| ---------------------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ground.stilt`         | true      | Open stilt floor with columns in the trim colour. `false`: a closed ground floor with large windows and a glass entrance in the middle of the front.                |
| `ground.parking`       | true      | Cars parked under the stilts along the front.                                                                                                                       |
| `ground.lobby`         | true      | A lobby block in the trim colour with a lit glass door, in the middle under the building.                                                                           |
| `top.parapet`          | plain     | `plain`: a 1 m parapet in the body colour. `overhang`: a white (trim) roof slab sticking out 0.9 m with a raised edge.                                              |
| `top.terrace.planters` | false     | Planters with shrubs along the front of the roof.                                                                                                                   |
| `top.headRoom`         | true      | The staircase and lift room on the roof, in the body colour. Set `false` only when the pictures clearly show a roof without one.                                    |
| `compound.wall`        | true      | A compound wall with pillars along the site's front.                                                                                                                |
| `compound.gate`        | bars      | `slats` (horizontal slats), `bars` (upright bars) or `solid`.                                                                                                       |
| `colours.body`         | warm-grey | The main wall colour.                                                                                                                                               |
| `colours.trim`         | white     | Sills, sunshades, slab edges, balcony floors, a balcony frame's back wall, the overhang, stilt columns, the lobby, planters, and a band or screen without a colour. |
| `colours.accent`       | charcoal  | Window frames inside boards and boxes, a balcony frame without `frameColour`, a wood box's sides, bar railings, the middle bar of an unframed window.               |
| `colours.wood`         | teak      | Boards and boxes without a `material`.                                                                                                                              |

## 7. Reading the inputs

- **A 3D render** (like the sample). It shows the front and usually one side, in perspective. The front is the side with the gate, the entrance and the road. If the second face is on the left of the picture, it is the left side (the last side of the outline); on the right, it is side 2. Measure on the face you see most squarely. A face seen at a steep angle is squeezed, and its far end is squeezed most: take its length from a floor plan if there is one, or from a typical size (section 10), and split it into bays by eye, remembering that the far bays look narrower than they are.
- **A flat elevation drawing** ("FRONT ELEVATION", "SIDE ELEVATION", "REAR ELEVATION"). No perspective, so it is the best for measuring. It is drawn as seen from outside, so left to right in the drawing is the bay order. Use printed measurements when there are any (section 10).
- **A floor plan** (the typical floor plan). Use it for the **outline only**: the overall width and depth, and the shape. Pick the nearest shape from the list; use `points` only when none fits. The road is usually written on it ("ROAD", "30' WIDE ROAD") and marks the front. Balconies drawn outside the main walls are parts, not outline. Nothing inside the plan (rooms, flats, numbers) goes into the description.
- **A photo** of a built building. Read it like a render, but ignore clutter (wires, signs, cars, washing, AC units) and judge colours as the paint would look in daylight: shadow makes walls look darker, evening light makes them warmer.
- **A brochure PDF.** Read it with the Read tool and its `pages` setting (at most 20 pages at a time). Look for the elevation or render (often in the first pages), the typical floor plan and the site plan. Text such as "G + 4" or "Stilt + 4" is a hint for the floors check. The project's own G + N in the admin is what counts.

When there are several inputs, take the outline from the floor plan, the floors and the parts from the elevation or render, and the colours from the render or photo.

## 8. Counting floors and finding stilts

- **Count the rows of windows or balconies above the ground floor.** That is the N of G + N. Do not count the parapet, the head room on the roof or a basement.
- **Stilts:** an open ground floor with columns, parked cars and usually a lit lobby. Then `ground.stilt` is true, with `parking` when cars or parking show and `lobby` when a lobby shows (all three are true by default). A ground floor with flats, shops or a closed office lobby is `stilt: false`.
- **Compare with the project's G + N** (D2). The drawing always uses the project's own floors. If the picture shows a different count, say so in the output ("the picture shows G + 4, the project says G + 3: check the project's floors"). Run the check with the project's N: floor rows and wings above it are refused.

## 9. Numbering the sides and splitting them into bays

**Number the sides.** Side 1 is the front. Then go round anticlockwise seen from above: for a rectangle 2 is the right side, 3 the back and 4 the left side. For other shapes use the list in section 4 and confirm with the lengths the check command prints.

**Bays run left to right as seen from outside, facing that side.** So:

- on the front, left to right as in the picture;
- on the right side (side 2 of a rectangle), from the front corner to the back corner;
- on the left side (side 4 of a rectangle), from the back corner to the front corner;
- on the back, from the right end (as seen from the road) to the left end.

**Split a side into bays.** Walk along the side and cut it wherever the part or the wall colour changes from the bottom floor to the top. Each piece is one bay with one part. Then:

- Write each bay's width and make the row add up to the side's length (to 0.1 m is enough).
- If one floor is different (a box only on the top floor, a set-back, a frame that stops), give the side the most common row as `bays`, and add a row under `floors` for the floor that differs. Every floor row must also add up to the side's length.
- If a part covers only some floors and the wall is plain on the others, use the bay's `floors` list instead of a floor row.
- Fold strips narrower than about 0.5 m into their neighbour, unless they are a strong colour (then a `band`).

## 10. Measuring

**The ruler is one floor: 3.2 m.** Measure, in pixels, the height of one ordinary floor (slab to slab, sill to sill, or railing top to railing top on the next floor up). Pixels per metre = that height ÷ 3.2. Divide each width by it. Do not use the ground floor as the ruler: stilt floors are drawn in many heights.

- Measure on the face you see most squarely, and near the middle of the picture, where perspective squeezes least.
- **Printed measurements win.** Use the sizes written on a drawing or floor plan. Feet to metres: × 0.3048 (10' 6" = 3.2 m, 40' = 12.2 m, 60' = 18.3 m).
- Round to 0.1 m, or to 0.5 m when unsure.
- **Sanity check with typical sizes:** a bedroom window 1.2 to 1.5 m wide; a french door 1.2 to 1.8 m; a balcony 3 to 4.5 m wide and 1 to 1.5 m deep; a Chennai G + 3 to G + 5 on a 2,400 sq ft ground about 12 to 14 m wide and 15 to 18 m deep; a large apartment block 30 to 60 m long.

## 11. Choosing colours

Pick the nearest name, as the material would look in daylight:

| Name         | Looks like                                                                                 |
| ------------ | ------------------------------------------------------------------------------------------ |
| `white`      | Bright white paint, white trims.                                                           |
| `off-white`  | Slightly warm white.                                                                       |
| `cream`      | Pale yellow-white.                                                                         |
| `beige`      | Light brown-grey, sandstone.                                                               |
| `sand`       | Darker yellow-brown.                                                                       |
| `warm-grey`  | Grey with brown in it: textured paint, stone-look finishes.                                |
| `grey`       | Plain mid grey, cement.                                                                    |
| `light-grey` | Pale grey.                                                                                 |
| `blue-grey`  | Grey with blue in it.                                                                      |
| `charcoal`   | Dark grey: frames, ACP panels.                                                             |
| `black`      | Near black.                                                                                |
| `terracotta` | Orange-red clay tiles.                                                                     |
| `brick`      | Dark red-brown brick.                                                                      |
| `teak`       | Orange-brown, honey-coloured wood.                                                         |
| `walnut`     | **Dark chocolate-brown wood.** Most wood-look cladding (HPL) in renders is this, not teak. |
| `oak`        | Light tan wood.                                                                            |

- **Body** is the colour of most of the wall. **Trim** is the sunshades, slab edges and the overhang (usually white). **Accent** is the dark frames (usually charcoal). **Wood** is the default for boards and boxes.
- Give a part its own colour only when it differs from its role's colour: `colour` on a bay, `material` on boards and boxes, `frame` on windows, `frameColour` and `screenColour` on a balcony frame.

## 12. What to simplify

Aim for what a visitor would recognise from across the road: the outline, the big blocks of colour, where the balconies, frames and wood are, the windows, the roof edge and the gate. Then stop. Simplify, and list in the output:

- thin fins, louvres and grooves narrower than about 0.3 m (drop them, or use a `band`);
- textures (stone, tiles, grooves): a colour only;
- small differences between floors (a ventilator, one odd window): use the common row;
- railings' own patterns: `glass`, `bars` or `solid`;
- the exact screen design: the nearest of the four patterns;
- plants on balconies, signs, lights other than wall lights, AC units, pipes;
- the parapet's own colour above an overhang (the overhang is drawn in the trim colour);
- details of the gate and the compound wall;
- the sides the pictures do not show (left out, so they get the plain wall with windows).

Do not invent what you cannot see: leave it out and the default applies.

## 13. When to suggest a new part

Suggest a new part when a feature **is big or makes the building's look** (it covers a large share of a side, or the building is known by it) **and no part can look close**, even with a different colour or size. Examples: curved corner balconies, a full-height glass wall, a roof pergola, a sloped or curved roof, a canopy over the entrance, full-side vertical fins, an L-shaped corner window. Do not suggest a new part for a small detail: simplify it.

Do not force a close part that would look wrong (a `box` for a curved balcony), and never write a part or a field that does not exist: the check refuses it.

How:

1. Name the part in lower case with hyphens, for example `corner-balcony`.
2. Say where it is in the picture, why the nearest part (name it) would look wrong, and which fields it would need (width, floors, how far it sticks out, a colour).
3. Still give the best description with today's parts, so the owner can paste it now.
4. Ask in bold, for example: **Shall I build the part `corner-balcony` in a pull request?**
5. Only on the owner's OK, build it as a normal pull request to `develop`: the list in `src/features/explore/elevation/parts.ts`, its rules in `src/features/explore/elevation/schema.ts`, its pieces in `src/features/explore/plan/elevation.ts`, its drawing in `src/features/explore/scene/kits/elevation/`, tests for each, and this guide's table. Follow `AGENTS.md`. After it merges, give the description that uses it.

## 14. The check command

```bash
npm run elevation:check -- <file> --floors N
```

- `<file>` is the description saved as a JSON file, outside the repo.
- `--floors N` is the project's N of G + N. Without it, floor rows and wings are not checked against the building's height.
- It uses the same rules as the admin box and the server (`checkElevation`), and it never opens a browser or the site.
- **OK** is followed by the outline's side lengths (check them against your side numbers) and notes, if any. A note such as "the bays add up to 12 m of the side's 13 m" is not a mistake, but usually means a missing bay.
- **NOT OK** is followed by the problems in plain words, each naming the place ("Side 1, bay 2: …"). Fix them all and run it again.

## 15. What to give the owner

Give exactly these, in this order:

1. **The project and its floors:** the project's name, and the G + N to check, for example "The picture shows G + 3 on stilts. Check that the project's floors box says G + 3 before saving."
2. **The description** in one `json` block, ready to paste.
3. **The check:** "`npm run elevation:check` says OK for G + 3."
4. **What I simplified:** a short list (section 12).
5. **Parts that would match better:** new parts worth adding (section 13), each with one line on why; or "none".
6. **How to use it:** "In admin, open the project, go to **3D building**, paste the description, press **Check**, look at the preview, then press **Save**."

## 16. Worked examples

### Example 1: the sample picture (G + 3 on stilts)

The picture is a 3D render seen from the front-left corner. It shows the front, with the gate and the compound wall, and the left side.

- **Floors:** an open stilt floor with columns, parked cars and a lit lobby, then three floors. G + 3.
- **Ruler:** one floor on the front, near the middle of the picture, is about 105 px high, so about 33 px per metre.
- **The front (side 1), left to right**, about 410 px, so 13 m:
  - a narrow strip of warm-grey wall with small white-framed windows under white sunshades, 1.5 m;
  - a charcoal frame round the balconies of floors 1 and 2, 7.8 m, with glass railings and a white tree-pattern screen in the middle;
  - a strip of dark brown wood boards with framed windows and wall lights on every floor, 3 m;
  - a white band at the right edge, 0.7 m.
- **The top floor of the front** is different: a wood box sticking out with framed windows (0.5 m from the corner, 4.3 m wide), warm-grey wall, a recessed balcony with a glass railing, then the same wood strip and white band.
- **The left side (side 4), from the back corner to the front corner.** It is seen at a steep angle, so its length (17 m) comes from typical sizes and its bays are split by eye: a charcoal strip with small windows and sunshades, 3 m; a white strip with one small window, 2 m; recessed balconies in white, 3 m; a light-grey band, 0.6 m; then warm-grey wall with two columns of small windows with sunshades, 8.4 m.
- **Top:** a white overhanging roof slab with planters and shrubs along the front. No head room shows, but the roof itself is out of sight, so it stays (the default).
- **Compound:** a wall with pillars and a slatted gate.
- **Colours:** body warm-grey, trim white, accent charcoal, wood walnut (the boards are dark chocolate-brown, not orange).

Check: `npm run elevation:check -- example-1.json --floors 3` says OK.

```json
{
  "version": 1,
  "outline": { "shape": "rectangle", "width": 13, "depth": 17 },
  "ground": { "stilt": true, "parking": true, "lobby": true },
  "sides": {
    "1": {
      "bays": [
        { "width": 1.5, "part": "window", "size": "small", "frame": "white", "sunshade": true },
        {
          "width": 7.8,
          "part": "balcony-frame",
          "floors": [1, 2],
          "sticksOut": 1.5,
          "railing": "glass",
          "screen": "tree",
          "frameColour": "charcoal"
        },
        {
          "width": 3,
          "part": "boards",
          "material": "walnut",
          "window": "framed",
          "wallLights": true
        },
        { "width": 0.7, "part": "band", "colour": "white", "sticksOut": 0.15 }
      ],
      "floors": {
        "top": [
          { "width": 0.5, "part": "wall" },
          {
            "width": 4.3,
            "part": "box",
            "material": "walnut",
            "sticksOut": 0.9,
            "window": "framed"
          },
          { "width": 1.2, "part": "wall" },
          {
            "width": 3.3,
            "part": "balcony",
            "sticksOut": 0,
            "railing": "glass",
            "colour": "white"
          },
          {
            "width": 3,
            "part": "boards",
            "material": "walnut",
            "window": "framed",
            "wallLights": true
          },
          { "width": 0.7, "part": "band", "colour": "white", "sticksOut": 0.15 }
        ]
      }
    },
    "4": {
      "bays": [
        {
          "width": 3,
          "part": "window",
          "colour": "charcoal",
          "size": "small",
          "frame": "white",
          "sunshade": true
        },
        {
          "width": 2,
          "part": "window",
          "colour": "white",
          "size": "small",
          "frame": "white",
          "sunshade": true
        },
        { "width": 3, "part": "balcony", "sticksOut": 0, "railing": "glass", "colour": "white" },
        { "width": 0.6, "part": "band", "colour": "light-grey", "sticksOut": 0.1 },
        {
          "width": 8.4,
          "part": "window-row",
          "every": 4.2,
          "size": "small",
          "frame": "white",
          "sunshade": true
        }
      ]
    }
  },
  "top": { "parapet": "overhang", "terrace": { "planters": true } },
  "compound": { "wall": true, "gate": "slats" },
  "colours": { "body": "warm-grey", "trim": "white", "accent": "charcoal", "wood": "walnut" }
}
```

What I simplified:

- the vertical wood fins beside the tree screen and beside the top-floor balcony;
- the two-tone window frames on the wood strip (white outside, charcoal inside): framed in charcoal;
- the warm-grey parapet above the white overhang: drawn white;
- on the left side, the top floor's smaller windows without sunshades: the same as the floors below;
- the right side and the back are not in the picture: plain wall with windows.

Parts that would match better: none needed. Wood fins (thin upright wood strips standing off the wall) would add a little.

### Example 2: a G + 4 with a wood strip

A typical Chennai G + 4 on stilts, from a front elevation drawing and a render of the front-right corner. The floor plan prints 39' 4" × 52' 6", so 12 × 16 m.

- **The front (side 1):** a large charcoal-framed window with a sunshade, 3 m; a full-height strip of upright teak boards, 1.5 m; a balcony sticking out 1.2 m with a glass railing, 4.5 m; a medium framed window with a sunshade, 3 m. The same on every floor.
- **The right side (side 2), from the front corner:** a balcony with a bar railing, 3 m; then windows about every 3.2 m with white frames and sunshades, 13 m.
- **Top:** a plain parapet and a head room. **Compound:** a wall and a gate of upright bars.
- **Colours:** cream walls, white trim, charcoal frames, teak wood (honey-coloured, not dark).

Check: `npm run elevation:check -- example-2.json --floors 4` says OK.

```json
{
  "version": 1,
  "outline": { "shape": "rectangle", "width": 12, "depth": 16 },
  "ground": { "stilt": true, "parking": true, "lobby": true },
  "sides": {
    "1": {
      "bays": [
        { "width": 3, "part": "window", "size": "large", "frame": "charcoal", "sunshade": true },
        {
          "width": 1.5,
          "part": "boards",
          "material": "teak",
          "direction": "vertical",
          "window": "none"
        },
        { "width": 4.5, "part": "balcony", "sticksOut": 1.2, "railing": "glass" },
        { "width": 3, "part": "window", "size": "medium", "frame": "charcoal", "sunshade": true }
      ]
    },
    "2": {
      "bays": [
        { "width": 3, "part": "balcony", "sticksOut": 1, "railing": "bars" },
        {
          "width": 13,
          "part": "window-row",
          "every": 3.2,
          "size": "medium",
          "frame": "white",
          "sunshade": true
        }
      ]
    }
  },
  "top": { "parapet": "plain", "headRoom": true },
  "compound": { "wall": true, "gate": "bars" },
  "colours": { "body": "cream", "trim": "white", "accent": "charcoal", "wood": "teak" }
}
```

### Example 3: a G + 5 L-shape with a set-back top floor

A G + 5 on a corner plot, from a brochure: the typical floor plan shows an L, 20 m along the main road and 18 m deep, with the back-right corner (8 × 8 m) left open as a garden. The render shows the front and the right side (the side road). The top floor of the front-right block is set back, leaving a terrace.

- **Outline:** `L` with the `back-right` cut. The check prints its sides: 1 front 20 m, 2 right 10 m, 3 and 4 the cut's walls 8 m each, 5 back 12 m, 6 left 18 m.
- **Set-back:** a wing over the front-right block (across 12 to 20 m, back 0 to 10 m) stops 1 floor lower.
- **The front (side 1):** small charcoal-framed windows close together, 5 m; a charcoal frame round the balconies of every floor with a leaves screen, 6 m; a terracotta band, 1 m; a balcony sticking out with glass, 4 m; a large framed window with a sunshade, 4 m.
- **The right side (side 2), from the front corner:** a balcony with bars, 3.5 m; windows with sunshades, 6.5 m.
- **Top:** a plain parapet and a head room. **Compound:** a wall and a solid gate.
- **Colours:** off-white walls, white trim, charcoal frames; no wood shows (oak is set but not used).

Check: `npm run elevation:check -- example-3.json --floors 5` says OK.

```json
{
  "version": 1,
  "outline": {
    "shape": "L",
    "width": 20,
    "depth": 18,
    "cutWidth": 8,
    "cutDepth": 8,
    "cut": "back-right"
  },
  "wings": [{ "across": [12, 20], "back": [0, 10], "floorsLower": 1 }],
  "ground": { "stilt": true, "parking": true, "lobby": true },
  "sides": {
    "1": {
      "bays": [
        { "width": 5, "part": "window-row", "every": 2.5, "size": "small", "frame": "charcoal" },
        {
          "width": 6,
          "part": "balcony-frame",
          "sticksOut": 1.5,
          "railing": "glass",
          "screen": "leaves",
          "frameColour": "charcoal"
        },
        { "width": 1, "part": "band", "colour": "terracotta", "sticksOut": 0.2 },
        { "width": 4, "part": "balcony", "sticksOut": 1.2, "railing": "glass" },
        { "width": 4, "part": "window", "size": "large", "frame": "charcoal", "sunshade": true }
      ]
    },
    "2": {
      "bays": [
        { "width": 3.5, "part": "balcony", "sticksOut": 1, "railing": "bars" },
        {
          "width": 6.5,
          "part": "window-row",
          "every": 3.2,
          "size": "medium",
          "frame": "white",
          "sunshade": true
        }
      ]
    }
  },
  "top": { "parapet": "plain", "headRoom": true },
  "compound": { "wall": true, "gate": "solid" },
  "colours": { "body": "off-white", "trim": "white", "accent": "charcoal", "wood": "oak" }
}
```

A part that would match better here: if the render showed the corner balconies wrapping round the building's front-right corner, that is a `corner-balcony` (section 13), not two balconies.
