# Team mate guide: working with Claude

For every developer and team mate, including people who do not write code. You describe a task, Claude asks its questions, you agree, and Claude does the rest up to the pull request. The owner merges it. You cannot break the live site by following this guide: GitHub refuses a push to `main` or `develop`, and only the owner can merge.

This repository is **public**. Never put a password, key, customer name, phone number or email in a file, a task or a pull request.

## 1. Set up once

1. Send the owner your GitHub username and accept the invitation email. Turn on two-factor sign-in for your GitHub account.
2. Install Git, Node.js 24, the GitHub CLI and the Claude desktop app.
3. Sign in to GitHub on your computer. Run `gh auth login` in a terminal and follow the steps, with your own account.
4. Get the project. Use a short folder path that is not inside OneDrive:

   ```bash
   gh repo clone crsathish14/finds-prop
   cd finds-prop
   git switch develop
   npm ci
   ```

5. Open the `finds-prop` folder in Claude and say: "Run `npm run doctor` and help me fix what it reports."
6. To see the site on your computer, ask the owner for the three dev values that are safe in a browser (the site address, the dev Supabase address and its publishable key). Put them in a file named `.env.local` yourself; do not paste them into the chat. You do not need any other key. If someone offers you one, say no.

## 2. Do a task

1. Open a **new chat** for each task, in the project folder. One chat makes one pull request. If you ask for a second task in the same chat, Claude will not start it; it gives you a sentence to paste into a new chat. Corrections to the same pull request stay in the same chat.
2. Say what you want in plain words. Name the page, what it shows now and what it should show. For example: "On the contact page, the button says 'Submit'. Change it to 'Send message'."
3. **Claude does not start building.** It reads the project, checks what else uses that part, and asks you its questions. Answer all of them. If you do not know an answer, ask the owner. If you are only partly sure, say "not sure"; Claude shows that to the owner.
4. Claude shows a short **task brief**: what it will build, what else it affects, what stays the same, the risks and the plan. A second Claude has already looked for missing questions, so this can take a few minutes. Read it.
   - If it is right, reply **yes**.
   - If something is wrong, say what. Claude changes the brief and shows it again.
5. After your yes, Claude does everything in one go: it builds, tests, pushes and opens the pull request, and fixes checks that fail. If it finds that something else must change too, it stops and asks you again.
6. Look at the result. Ask Claude to start the site and show you the page.
7. Send the owner the pull request link. **The owner reviews and merges.** You cannot merge it yourself, and that is on purpose.

One task, one chat, one pull request. Small ones are merged faster.

## 3. What you can ask for

| Kind of work                                                   | What happens                                                                |
| -------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Pages, wording, layout, features, bug fixes, guides            | Claude builds it after your yes                                             |
| Database, payments, legal text                                 | Claude builds it after your yes and **warns the owner** in the pull request |
| Sign-in, new packages, project settings (checks, hooks, rules) | **Claude does not build it.** Ask the owner                                 |

These limits are also checked on GitHub, so a pull request that crosses them stays red.

## 4. When something goes wrong

- **Claude asks for permission and you do not understand it:** choose No, and ask it to explain in simple words.
- **You want to throw the work away:** say "Leave this branch and start again from develop." Nothing on the site changes, because nothing was merged.
- **You pasted a password or key by mistake:** tell the owner at once, even if you deleted it. It has to be replaced.
- **You are not sure:** ask the owner before you continue.
