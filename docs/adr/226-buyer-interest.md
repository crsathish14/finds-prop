# ADR-226 · Buyer interest: quiet points, the customer's own yes, and shares made by the admin

- Status: Accepted. Owner in chat, 30 Nov 2026: `INTEREST_LEADS_PLAN.md` approved (every decision and every word in it), plus three answers: the switch goes in a new dashboard tab "Settings"; the notice for a home (a listing) says "Would you like the owner to call you?" (projects keep "builder"); homes posted by a private owner are left out of the admin page and never get the notice, but their points are still counted. Built behind `FLAG_BUYER_INTEREST`, off until the owner and a lawyer approve the privacy policy paragraph (`docs/legal/buyer-interest-policy-draft.md`).
- Date: 2026-11-30
- Related: ADR-124 (retention), ADR-128 (AI chat), ADR-206 (the chat's signed state), ADR-225 (project leads keep the account), DEC-28 (retention windows)
- Class: C2. Migrations (three server-only tables, a profile column, two lead columns, functions), the chat's after-turn step, website hooks, a customer setting, a notice, an admin page.

## Context

The owner earns money by passing interested customers to builders and agents. India's DPDP Act 2023 needs the customer's consent before their details reach a builder. The AI chat's flow must not change at all.

## Decision

1. **Points, quietly** (`interest_actions`, server-only like `ai_usage_events`). For a signed-in customer only, per home or project (not per builder), over a moving 30-day window; each action is deleted 30 days after it happened by the nightly retention job. Points: asked its details 1 (each message), opened its page 1 (once a day), EMI or price worked out 2, compared it 2 (once a day), asked about its builder or agent 1, saved it 3 (once in 30 days), asked about visit days 3, came back to it on another day 2 (once a day). A check ties each action to its points. `record_interest` is the only way in (service role); it records nothing for a home or project a visitor cannot see.
2. **From the chat, only from the tools that ran**, never from message text: details from `get_property` / `get_project`, compare from `compare_properties` / `compare_projects`, EMI from `calculate_emi` and builder from `get_builder` when exactly one home or project was looked up in that message (neither tool names one), visit days from `propose_site_visit`. Recorded after the turn, with the flag on and the customer signed in. The system prompt, the tool list and the replies are the same with the flag on and off (a test says so).
3. **From the website**: a home's or project's page opened, the compare page, the save heart.
4. **Route A, the opt-in** (`profiles.builder_contact`): "Let builders and agents contact me", off by default, in a new dashboard tab "Settings". Changing it writes `consent.builder_contact` to the audit log.
5. **The backup, the customer's own yes**: at 5 points for a home whose poster is a builder or an agent, a notice slides in at the top for 8 seconds (paused while hovered or focused): "Interested in {home}? Would you like the builder to call you?" ("owner" for a listing), Call back / Not now. One notice a day across tabs and devices; Not now, the close button or no answer pause that home 6 days, a second Not now 30 days; Call back, a direct enquiry or a site visit 30 days; never while typing or while the chat answers; never for a home the chat offered or showed a confirm card for in that conversation (read from the chat's signed state, ADR-206). Call back writes `consent.call_back`. The rules are in `next_interest_notice` and `answer_interest_notice`.
6. **The admin shares** on the page "Buyer interest" (under Leads): rows per customer per home, grouped by builder or agent, with 3 or more points or a call back; what earned the points, the opt-in, "Shared this week: n of 3", the call back, "Enquired directly on {date}". "Send to builder" works only with the opt-in or a call back, once per customer per home, at most 3 builders or agents per customer per week, not within 30 days of a direct enquiry; an optional note goes with it. `admin_share_interest` checks every rule under a lock and writes `interest.shared` (ids and the kind only). "Dismiss" moves a row to a Closed tab, which can be brought back; nothing is deleted by hand.
7. **What the builder or agent gets**: a lead of type "Referred by findsprop" with its kind (call back or interest): a `project_leads` row with `kind = 'referral'` for a project, an `enquiries` row with `referral_kind` (and no sender account) for an agent's home. They never see points or the list.
8. **What the customer sees**: My enquiries shows "Your details were shared with the builder of {home} on {date}." only after a share (`my_interest_shares`).
9. **Retention** (ADR-124): actions 30 days; a customer's notice and Closed state for a home 12 months after its last change; a share 24 months, like the lead (the last two provisional, DEC-28).

## Consequences

- Production needs the seven migrations `20261130120000` to `20261130120600` applied by hand before the app that uses them is deployed. With the flag off nothing is recorded, shown or sent.
- The privacy policy needs the new paragraph (owner and a lawyer) before the flag goes on.

## Tests

`supabase/tests/buyer_interest.test.sql` (DB-FN-record_interest, DB-CHK-interest-points, DB-PRIV-interest-server-only, DB-FN-set_builder_contact, DB-FN-next_interest_notice, DB-FN-answer_interest_notice, DB-CHK-referral-leads, DB-FN-admin_buyer_interest, DB-FN-admin_share_interest, DB-FN-admin_close_interest, DB-FN-my_interest_shares, DB-FN-run_retention-interest); the matrix, the function catalogue and the retention tests gain the new tables and functions. Recording: `UT-buyer-interest-chat-unchanged` (the prompt, the tools and the events are the same with the flag on and off), `UT-buyer-interest-chat-points`, `UT-buyer-interest-site`, `UT-buyer-interest-page-trackers`. Customer: `UT-interest-notice`, `UT-buyer-interest-notice-rules`, `UT-buyer-interest-notice-host`, `UT-buyer-interest-settings-tab`; Design Lab "Feedback": Buyer interest notice, Contact setting.
