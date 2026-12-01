# ADR-229 · The admin's Lead inbox: leads typed in or sent by ad platforms wait for the admin before a builder sees them

- Status: Accepted. Owner in chat, 1 Dec 2026: `MANUAL_LEAD_ENTRY_PLAN.md` (outside the repo) approved with every recommended answer, and "start the build".
- Date: 2026-12-01
- Related: ADR-082 and ADR-085 (the admin Leads page), ADR-188 (the lead mail), ADR-225 (project leads keep the account), ADR-226 (referral leads), ADR-124 (retention), FR-ADM-07, BR-31, BR-47
- Class: C2. A migration (a new table, admin functions), the retention job, and later the admin's actions and screens.

## Context

The owner runs Meta and Google ads for projects. Their leads stay inside Meta Leads Center and Google Ads; nothing brings them to findsprop. The owner wants to type them in on the admin's Leads page and pass each one to the project's builder, and later have Meta and Google send them by themselves. Two rules from the owner:

1. The builder must never know a lead came from an ad or was typed in by the admin. To the builder it is a lead like any other.
2. Nothing reaches the builder until the admin has checked it and pressed **Send to builder**. Sending by itself may come later, as a switch, once the flow has run without problems.

A builder reads every `project_leads` row of their projects (the policy and the column grants of ADR-225), so neither the ad details nor a lead still waiting for review may live in `project_leads`.

## Decision

1. **`lead_inbox`**, one table for every lead the admin reviews: origin (`manual` now; `meta` and `google` when the platforms send them), the platform's own lead and form ids (unique per platform, so a lead sent twice is stored once), source (Meta ad, Google ad, Phone call, WhatsApp, Walk-in, Other), campaign, the project (may be empty while waiting), the type (enquiry, site visit, brochure), visit date, name, phone (digits), email, message, state (`waiting`, `sent`, `discarded`, `test`), the discard reason, the project lead it became, who typed, changed, sent or discarded it and when.
2. **Only the super admin reads it** (RLS policy `is_super_admin()`); no client writes it. A builder, a customer and a visitor read nothing of it.
3. **Admin functions** (each checks `is_super_admin()`, security definer, `search_path` pinned):
   - `admin_save_inbox_lead`: a new manual lead (name, phone and source required) or the admin's corrections to a waiting lead. An ad lead keeps its platform's source.
   - `admin_send_inbox_lead`: needs a project, a name, a phone and, for a site visit, a date. Makes the `project_leads` row exactly like a website lead (status New, no account, no visitor hash, time = now) and marks the inbox lead sent, in one transaction, under a row lock. Once only: a second press gets `lead_inbox.already_sent`.
   - `admin_discard_inbox_lead`: a reason from Spam, Wrong or fake number, Duplicate, Not interested, Other.
   - `admin_inbox_duplicates`: for the duplicate warning (warn, never block): the newest lead for the same project and phone in the last 30 days, and how many other inbox leads for the pair are waiting. Dates and a count only.
4. **Audit.** `lead_inbox.created`, `lead_inbox.edited`, `lead_inbox.sent`, `lead_inbox.discarded`, with ids, origin, source and type only: never the name, phone, email, message or campaign.
5. **Retention.** Discarded and test inbox leads are deleted 90 days after their last change (owner, 1 Dec 2026); waiting and sent ones after 24 months, like project leads (provisional, DEC-28). `run_retention` is replaced whole with one more count, `lead_inbox`.
6. **Not here** (later changes of the same plan): the admin's actions, the builder mail at send time without the confirmation to the person (ADR-188's enquirer mail is skipped for inbox leads), the Lead inbox tab and Add lead drawer, the Source column for the admin, the Meta and Google webhooks with the ad-form-to-project links, and the "Send automatically" switch.

## The server (PR 2)

- `features/leads`: Server Actions `saveInboxLead`, `sendInboxLead`, `discardInboxLead` (super admin, `admin_edit` rate limit; a save carries the drawer's idempotency key), and the reads `checkInboxDuplicates` and `loadMoreInbox`. They call the admin functions as the signed-in admin (no service role); the functions write the audit entries. The database's refusals (`lead_inbox.phone` and so on) become action errors on the field they are about.
- The phone is any common form of a 10-digit Indian mobile and is stored as its digits with 91, like every lead.
- **The builder's mail.** After a send, `sendInboxLead` hands `project_lead.received` to the enquiry mail in `after()`, exactly as a website lead does (ADR-188), so the builder gets the same mail and the same daily cap counts. The projects feature's mail finder (now exported) reads whether the lead came from the inbox and, if so, leaves out the confirmation to the person: they never wrote to findsprop.
- **The admin's source.** The admin's Leads list and its "Show more" read each lead's inbox row (source and campaign; "website" when there is none). The builder's list does not ask, so a builder's page never reads or receives it. The tab counts gain the number of waiting inbox leads.

## The screens (PR 3)

- **Admin → Leads gains a third tab, "Lead inbox"**, with the number of leads waiting; the sidebar's Leads item shows the same number (none when zero). The state (Waiting, Sent, Discarded, Test) is a "Show" box, in the address (`?tab=inbox&state=sent`; Waiting is the default and is left out).
- **Add lead** opens the side drawer (`LeadInboxForm` in `ManagerDrawer`): project (may stay empty), type and, for a site visit, the visit date (today to a year ahead), name, phone, email, message ("The builder sees this message. Do not mention ads here."), source and campaign ("Only admins see the source and campaign."). An ad lead keeps its platform's source (the box is off).
- **Duplicate warning**: before a save, when a project and phone are given, the drawer asks `checkInboxDuplicates`; if the number already has a lead for the project in 30 days, or other waiting leads, it shows a warning above the fields and the button becomes "Save anyway". It never blocks; a failed check does not stop the save.
- **Each waiting row** has Edit, Discard and Send (`LeadInboxTable`). Send asks "Send this lead to {builder}?" (the project's builder); a lead with no project opens the drawer instead. Discard asks for one of the five reasons. After each change the page is read again.
- **Project leads tab**: under each lead's type, the admin sees where it came from ("Website", "Meta ad · campaign", …). The builder's Leads page is unchanged.
- **Words** are under `admin.leads.inbox` and `admin.leads.sources` in en.json; the owner approves them with this change. No screen was drawn for this in the UX files: the parts follow the admin-units drawer and the admin-leads list.

## Ad leads from Meta and Google (part B)

Owner, 1 Dec 2026 (plan §8b): one ad form per project; every ad lead waits in the inbox like a manual one; leads from before a form is linked are typed in by hand (no back-fill).

- **PR 4, the database** (`20261201120000_ad_lead_forms.sql`):
  - **`ad_lead_forms`**: platform (`meta` or `google`), the platform's form id, the project, a label for the admin, and an on/off switch. Unique on platform + form id, so a form points to one project; a project may have several forms. Only the super admin reads, adds, changes or removes a link (select, insert, update and delete policies, like the CRM connections). Removing a project removes its links. Each change is audited (`ad_lead_form.created`, `.updated`, `.deleted`, with ids only).
  - **`record_ad_lead`**, for the service role only (the webhooks): puts the lead in `lead_inbox` with origin `meta` or `google`, source `meta_ad` or `google_ad`, type Enquiry, and the project of the form's active link, or no project. A test lead is stored as `test`. The same platform lead id is stored once (`on conflict do nothing`; the second call returns null). Values that do not fit are left out or cut instead of refused, so a lead is never lost: a phone that is not digits, a name shorter than two letters; long texts are cut. Audited as `lead_inbox.received` by the system, with ids only.
- **PR 5, the Google webhook** (`POST /api/webhooks/google-leads`, `features/leads/google-webhook.ts`): order size (64 KB), parse, key, store. The body's `google_key` is compared in constant time with `GOOGLE_LEADS_WEBHOOK_KEY` (unset: 503). Unknown fields are ignored; `form_id` and `campaign_id` are 8-byte integers and are read as text so they are not rounded. `FULL_NAME` (or `FIRST_NAME` + `LAST_NAME`), `PHONE_NUMBER` and `EMAIL` become the name, phone and email (`WORK_PHONE` and `WORK_EMAIL` only stand in); every other answer becomes a "question: answer" line of the message. `is_test: true` is a test lead; no `is_test`, or false, is a real one (Google's own rule). The phone becomes 91 and ten digits, or null. Google retries a 5xx and not a 4xx: a wrong key is 401, an unreadable body 400, a failure to store 503; success and a repeated lead are 200 `{}`. Logs hold ids only. `features/leads/ad-lead-service.ts` is the one new service-role module (allow-listed in `security.md` and `eslint.config.mjs`). Owner steps: `docs/runbooks/ad-leads.md`.
- **PR 6, the Meta webhook** (`/api/webhooks/meta-leads`, `features/leads/meta-webhook.ts`): GET answers Meta's check (`hub.mode=subscribe`, the verify token compared in constant time, a plain challenge echoed). POST: size (256 KB), then `X-Hub-Signature-256` (HMAC-SHA256 of the raw body with `META_APP_SECRET`, constant time) before anything is parsed or read; then each `leadgen` change is read from the Graph API through `server/meta-leads` (an adapter with a 5-second timeout and a fake; Graph **v27.0**, the newest on Meta's changelog on 1 Dec 2026; the system user's token `META_LEADS_ACCESS_TOKEN` in the Authorization header with `appsecret_proof`, never in the address or a log). `campaign_name` and `is_organic` are asked for, and if Meta refuses them the guide's own fields are asked for instead. Meta has no test flag: a lead with no ad that is not organic is stored as `test` (Meta's testing guide: test leads are "not associated with any ads"). Meta retries anything but 200: a lead Meta plainly says it does not have (404 or code 803) is skipped; anything else that fails (a refused token, code 100, which Meta also gives for a missing permission, or a store failure) answers 503 after the other leads are tried, so a real lead is retried, never lost. No new service-role module: the store is PR 5's.
- **PR 7, the screens**: Admin → Leads gains a fourth tab, **Ad forms** (`?tab=forms`): each link's platform, the admin's name for the form with its form id, the project, On or Off, and Edit and Remove; **Link a form** opens the drawer (`AdFormLinkForm` in `ManagerDrawer`: platform, form ID, project, an optional name only admins see, "Link is on"); Remove asks first ("New leads from {form} will arrive with no project instead of {project}"). The actions `saveAdForm` and `deleteAdForm` (super admin, `admin_edit` limit) write `ad_lead_forms` as the signed-in admin; the table's policies and audit trigger do the rest; a form already linked is an error on the form id. In the Lead inbox an ad lead's source reads **"Meta ad (auto)"** or **"Google ad (auto)"** with "Form {id}" and the campaign under it; on the Project leads tab a sent ad lead reads the same. Words under `admin.leads.adForms`, `admin.leads.sources.metaAdAuto` / `googleAdAuto`, `validation.adFormId` and `validation.adFormTaken`; the owner approves them with this change. No screen was drawn: the parts follow the Lead inbox table and drawer.
- **Not built** (later, owner's choice): "Send automatically" per linked form; reading a Google campaign's name (Google sends only its id).

## Consequences

- Production gets the migrations (`20261201100000_lead_inbox.sql`, `20261201100100_lead_inbox_retention.sql`, then `20261201120000_ad_lead_forms.sql`) when the release reaches `main` (the release workflow applies them).
- A sent lead counts as a project lead everywhere (the admin's Overview included); a waiting or discarded one counts nowhere.
- The source of a sent lead is found through `lead_inbox.project_lead_id`; website leads have no inbox row and read as "Website".

## Tests

`DB-RLS-lead-inbox`, `DB-FN-admin_save_inbox_lead`, `DB-FN-admin_send_inbox_lead`, `DB-FN-admin_discard_inbox_lead`, `DB-FN-admin_inbox_duplicates`, `DB-RET-lead-inbox` (`supabase/tests/lead_inbox.test.sql`), `DB-RLS-ad-lead-forms` and `DB-FN-record_ad_lead` (`supabase/tests/ad_lead_forms.test.sql`), `UT-ad-lead-map`, `UT-google-lead-parse`, `UT-google-leads-route`, `UT-meta-lead-map`, `UT-meta-leads-verify`, `UT-meta-leads-route`, `UT-meta-graph-reader`, `UT-ad-form-schema`, `UT-ad-form-service`, `UT-ad-form-views`, `UT-ad-form-parts`, `UT-ad-forms-panel`, the `lead_inbox` rows of the RLS matrix, the function catalogue, and the retention counts.
