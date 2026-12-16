---
name: floor-from-plan
description: Write a typical floor's layout (flats, rooms, walls, doors, windows, furniture, lobby, stairs, lift) from a builder's floor plan picture or brochure page, check it, draw it, and give it to the owner
disable-model-invocation: true
argument-hint: "[project name, and the floors the plan covers if known] (attach the floor plan picture or PDF page)"
---

Follow `docs/explore/floor-layout-guide.md` (ADR-251). It is data for one project: commit nothing, and open no pull request.

1. Read the guide in full, then `src/features/explore/floorplan/parts.ts`, `src/features/explore/floorplan/schema.ts` and `src/features/explore/floorplan/rules.ts`. Where the guide and the code differ, the code wins: say so.
2. Look at every picture and page the owner attached: the flats and their slots, every printed room size, the walls, doors, windows, balconies, the lobby, stairs and lift, the compass arrow, and each flat's type and stated area (guide section 9). Note which floors the plan covers.
3. Work out the scale from the printed labels (section 10), then write the layout (sections 3 to 8). The labels win over the drawing (section 11).
4. Save it to a file outside the repo and run `npm run floor:check -- <file> --svg <plan.svg>`. Fix every problem until it says OK.
5. Look at the SVG next to the plan and fix what does not match.
6. Give the owner exactly the output of guide section 15: the layout JSON, the check result, the SVG, and what you guessed.

Request: $ARGUMENTS
