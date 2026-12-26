# Playbook: start a developer's task

For every task given by anyone except the owner. Understand it, ask, get one "yes", then finish it in one go. Hooks refuse edits, commits, pushes and pull requests until step 5 is done.

## Before building

1. **Understand.** Read the request, the page or module it names, its requirements in `docs/requirements/` and the approved screens in `docs/ux-reference.md`. Do not guess what an unclear word means.
2. **Check what else it touches.** Search for every use of each component, function, message key, table and route you would change. List the pages and people (visitor, customer, builder, admin) that would notice. Check whether it already exists, whether another open pull request changes the same files (`gh pr list`), and which tests cover it.
3. **Check the area.** Sign-in, packages and project settings are not built for a developer: say so and stop. Database, payments and legal text can be built, with a warning (`scripts/policy/developer-areas.mjs` has the exact files).
4. **Ask every question together**, in plain words with no code terms. Ask about anything unclear, any choice with more than one sensible answer, each existing feature that would change, exact wording, phone and computer layouts, and empty and error states. Suggest an answer for each. Ask again if an answer raises a new question. If nothing is unclear, say so; do not invent questions.
5. **Write the brief and get a yes.** Create the branch first (`git fetch origin`, then `git switch -c feat/… origin/develop`). Write `.task-briefs/<branch, with every slash as a dash>.md` with the five headings below, show all of it in the chat and ask the developer to reply "yes". Only a plain yes counts. "Yes, but …" changes the task: update the brief, show it and ask again.

```md
## Requirement

## What it affects

## What stays the same

## Risks

## Questions and answers
```

## After the yes, in one go

6. Build exactly the brief, with its tests. Do not stop for permission between steps.
7. Run the commands `AGENTS.md` lists for what you touched.
8. Commit, push the branch and open a pull request into `develop`. Copy the brief into "Requirement and impact" at the top of the template. If you touched the database, payments or legal text, write what the owner must check after `Owner-warning:`.
9. Wait for the checks and fix what fails. Then give the developer the link and say that the owner reviews and merges it.

**Stop and go back to step 4** when you find something the brief does not cover: another feature that would change, a missing screen, or a blocked area.
