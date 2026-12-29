# Playbook: start a developer's task

For every task given by anyone except the owner. Understand it, ask, plan, get one "yes", then finish it in one go. Hooks refuse edits, commits, pushes and pull requests until step 8 is done.

**One chat, one task, one pull request.** A chat that has an agreed brief cannot start another task: the hooks refuse a second branch. Give the developer a sentence to paste into a new chat. Corrections to the same pull request stay in its chat.

## Before building

1. **Understand.** Read the request, the page or module it names, its requirements in `docs/requirements/` and the approved screens in `docs/ux-reference.md`. Do not guess what an unclear word means.
2. **Check what else it touches.** Run `node scripts/task-brief.mjs impact <files>` on the files you would change; it lists everything that uses them. Also search for the message keys, tables and routes. Work out which people (visitor, customer, builder, admin) would notice. Check whether it already exists, whether another open pull request changes the same files (`gh pr list`), and which tests cover it.
3. **Check the area.** Sign-in, packages and project settings are not built for a developer: say so and stop. Database, payments and legal text can be built, with a warning (`scripts/policy/developer-areas.mjs` has the exact files).
4. **Ask every question together**, in plain words with no code terms, with a suggested answer for each. Cover each topic of `docs/engineering/playbooks/question-checklist.md` for the task's types, plus whatever steps 1 and 2 left open. Do not ask what the request or the project already answers; write that answer down with where you found it. Ask again if an answer raises a new question. When the developer is not sure, mark the line `(not sure)`.
5. **Plan.** Only when the answers are in: the steps in the order of the work, how each risky part is tested, and how the change is undone.
6. **Write the brief.** Create the branch first (`git fetch origin`, then `git switch -c feat/… origin/develop`). Write `.task-briefs/<branch, with every slash as a dash>.md` with the headings below.
7. **Get it reviewed.** Run the `brief-reviewer` agent in the foreground with the path of the brief, and wait for its verdict. Ask the developer the questions it found, correct the brief and say under "Second review" what it found and what you changed. Run it again if the requirement changed. A task that only changes words needs no review: write "Not needed: only words". Then run `node scripts/task-brief.mjs check` and fix what it lists.
8. **Get a yes.** Show the brief in the chat in plain words, with the unsure answers first, and ask the developer to reply "yes". Only a plain yes counts. "Yes, but …" changes the task: update the brief, show it and ask again.

```md
## Request

<!-- the developer's own words -->

## Task type

<!-- all, or one or more types of the checklist: page, form -->

## Requirement

## What it affects

## What stays the same

## Risks

## Questions and answers

- [all-people] Who is this for? → Visitors only.
- [all-devices] Not relevant: the text is the same on every screen.

## Plan

### Steps

1. …

### Tests

### Undo

## Files

- src/features/example/example-list.tsx
- src/features/example/example-card.tsx (new)

## Used by

<!-- the lines of the impact command -->

## Second review
```

## After the yes, in one go

9. Follow the plan, with its tests. Do not stop for permission between steps. Only the files under "Files" can be changed; tests, documents, the Design Lab and generated types need no line.
10. Run the commands `AGENTS.md` lists for what you touched.
11. Commit, push the branch and open a pull request into `develop`. Fill in "Requirement and impact" at the top of the template from the brief. If you touched the database, payments or legal text, write what the owner must check after `Owner-warning:`.
12. Wait for the checks and fix what fails. Then give the developer the link and say that the owner reviews and merges it.

**Stop and go back to step 4** when you find something the brief does not cover: another file or feature that would change, a missing screen, or a blocked area.

## When a question was missed

When the owner says that something should have been asked, add it to `question-checklist.md` in its own small pull request.
