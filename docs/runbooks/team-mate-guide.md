# Team mate guide: small tasks with Claude

For someone who knows the business but does not write code. You describe a task, Claude makes the change on its own branch, and the owner merges it. You cannot break the live site by following this guide: GitHub refuses a push to `main` or `develop`, and only the owner can merge.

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

1. Open a **new chat** for each task, in the project folder.
2. Say what you want in plain words. Name the page, what it shows now and what it should show. For example: "On the contact page, the button says 'Submit'. Change it to 'Send message'."
3. Claude creates a new branch first, then makes the change. It cannot edit files on `main` or `develop`.
4. Ask to see the change: "Start the site and show me the page."
5. When it looks right, say: "Open a pull request into develop."
6. Wait for the checks on the pull request. If one is red, say: "The checks failed on my pull request. Read the log and fix it."
7. When every check is green, send the owner the link. **The owner reviews and merges.** You will not be able to merge it yourself, and that is on purpose.

One task, one chat, one pull request. Small ones are merged faster.

## 3. What you can take on

| Go ahead                                              | Stop and ask the owner first                                    |
| ----------------------------------------------------- | --------------------------------------------------------------- |
| Wording on a page, once the owner has agreed the text | Legal, privacy, consent or refund text                          |
| Spelling and small layout fixes                       | The database, or anything Claude calls a "migration"            |
| Guides and documents                                  | Sign-in, passwords, roles and permissions                       |
| Finding a bug and writing down how to repeat it       | Payments, SMS, email sending, or anything that costs money      |
| Testing a page and noting what is wrong               | A new package, tool or service                                  |
|                                                       | Files in `.github`, `.claude` or `scripts`, and any `AGENTS.md` |

If Claude says a change is "class C2", stop and send the owner what it said.

## 4. When something goes wrong

- **Claude asks for permission and you do not understand it:** choose No, and ask it to explain in simple words.
- **You want to throw the work away:** say "Leave this branch and start again from develop." Nothing on the site changes, because nothing was merged.
- **You pasted a password or key by mistake:** tell the owner at once, even if you deleted it. It has to be replaced.
- **You are not sure:** ask the owner before you continue.
