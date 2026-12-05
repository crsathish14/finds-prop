---
name: elevation-from-picture
description: Write a project's 3D building description from its elevation picture, render, photo, floor plan or brochure, check it, and give it to the owner to paste
disable-model-invocation: true
argument-hint: "[project name, and its G + N if known] (attach the picture)"
---

Follow `docs/explore/elevation-guide.md` (ADR-237). It is data for one project: commit nothing, and open no pull request unless the owner says yes to a new part.

1. Read the guide in full, then the parts list `src/features/explore/elevation/parts.ts` and the rules `src/features/explore/elevation/schema.ts`. Where the guide and the code differ, the code wins: say so.
2. Only an apartment, flat or office project (guide section 2). Note the project's G + N if the owner gave it.
3. Look at every picture and page the owner attached: the front, the floors, stilts, side numbers, bays, sizes and colours (guide sections 7 to 11).
4. Write the description with the existing parts only. Simplify the small things (section 12). For a big feature no part can show, name a new part and ask in bold before building it (section 13).
5. Save it to a file outside the repo and run `npm run elevation:check -- <file> --floors N` with the project's N. Fix every problem until it says OK, and read its notes.
6. Give the owner exactly the output of guide section 15.

Request: $ARGUMENTS
