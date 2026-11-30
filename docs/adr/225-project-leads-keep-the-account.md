# ADR-225 · A project enquiry keeps the account that sent it

- Status: Accepted. Owner in chat, 29 Nov 2026: PR 1 of `SAVED_AND_ENQUIRIES_PLAN.md` (the bug fix) approved; old project enquiries with no account are left out of My enquiries; the words "Enquiry" and "Site visit on {date}" approved.
- Date: 2026-11-30
- Related: ADR-046 (project page leads), ADR-188 (lead mails), FR-ACC-05 (sent enquiries), DEC-26 (one home enquiry per home per 24 hours)
- Class: C2. A migration (a column, column grants, a changed function, a new function), the My enquiries read, the project and home enquiry cards.

## Context

On dev the owner sent a project enquiry and a site visit (from the project page and from the AI chat's confirm card) and found neither in My enquiries. Both go through `submitProjectLead` to `submit_project_lead`, which stores the name and phone in `project_leads` but no account, so nothing links the lead back to the customer. My enquiries read only `enquiries` (homes). Also, after sending, the project page's card forgets it on a refresh and shows the empty form again; the home page's card has the same gap.

## Decision

1. **`project_leads.user_id`** (nullable, `on delete set null`): the account that sent the lead, passed by the server from the session (`defineAction`'s session), never from the browser. `submit_project_lead` gains `p_user_id` as its last argument (default null); the old eight-argument function is dropped and replaced, so old calls still work and the server's call is never ambiguous. Execute stays with the service role.
2. **Builders see nothing new.** The table-wide `select` grant to `authenticated` becomes a column grant of every column builders and the admin read today; `user_id` is not in it. The guard trigger keeps `user_id` fixed once stored (clearing it, as deleting the account does, passes).
3. **`my_project_leads()`** (security definer, `authenticated` only): the caller's own project enquiries and site visits (`auth.uid()`), newest first: id, kind, visit date, status, message, time, and the project's slug and name only while a visitor can still see the project.
4. **Old leads** have no account and are left out of My enquiries. A phone number is never used to match them.
5. **My enquiries** reads home enquiries and `my_project_leads()` together and shows one list, newest first, at most 60. A project row links to the project page and says "Enquiry" or "Site visit on 5 Dec 2026", with the same status words as a home ("Waiting for owner", "Contacted", "Closed") and the message. A project no longer shown says "A home that is no longer listed" (for customers a project is a home). The tab's number counts both.
6. **The project page** reads `my_project_leads()` for the project: when this customer already sent one, the built-in card starts with its thank-you note. The note now also has "View my enquiries" and "Enquire" (both existing words): "Enquire" opens an empty form with a new idempotency key, to send another. Answers kept while signing in again win over the note.
7. **The home page** reads whether this customer sent an enquiry about the home in the last 24 hours (the window in which the database refuses a repeat, DEC-26) and then starts with the existing "You already contacted this owner" state and its "View my enquiries" link. After the day the form comes back, which is the way to send another.

## Not changed

- A project with its own assigned form stores through `record_form_submission`, which mirrors a lead without an account; those still do not reach My enquiries, and that card is unchanged. A later change can pass the account there too.
- Mails about a lead (ADR-188) do not read the account.

## Consequences

- Production needs the migration `20261130100000_project_lead_account.sql` applied by hand before the app is deployed: the new app calls `my_project_leads()` and passes `p_user_id`.
- A `select *` on `project_leads` by a signed-in role now fails; the app names its columns everywhere (R-BE-06).

## Tests

`DB-FN-submit_project_lead-account`, `DB-PRIV-project_leads-user_id`, `DB-FN-my_project_leads` (`supabase/tests/project_lead_account.test.sql`); `UT-sent-project-leads`, `UT-sent-merge`, `UT-home-enquiry-already-sent` (the reads and the merge); `UT-enquiry-list-projects` (the rows); `UT-project-lead-already-sent`, `UT-project-lead-panel-sent` (the project card); `UT-home-enquiry-card-already` (the home card); `UT-project-lead-account` (the account passed to the store and the function).
