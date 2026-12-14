# Environment variables

Names only. A value never goes in the repository, in a chat or in a log (R-GEN-07, R-GEN-08). The app reads them in two files only: `src/server/env.ts` (server) and `src/lib/public-env.ts` (browser-safe, inlined into the page). The template is `.env.example`. A missing or malformed value stops the build or the boot with a message that lists names only.

## Where each kind lives

| Where                                   | What goes there                                                              |
| --------------------------------------- | ---------------------------------------------------------------------------- |
| `.env.local` (your machine)             | The dev project's values, for local work                                     |
| Vercel, Settings, Environment Variables | The deployed app. **Production, Preview and Development are set separately** |
| GitHub, Settings, Environments          | CI secrets. `dev` already holds `DEV_DATABASE_URL`                           |
| Supabase dashboard                      | Hook secrets, CAPTCHA and email settings (not environment variables)         |

Today Vercel's **Production** scope builds `develop` and uses the **dev** Supabase project (handoff, 1 Nov 2026), so give it the dev project's values and `APP_ENV=dev`. **Preview** builds validate the same variables, so they need the browser-safe three at least. When a real production project exists, it gets its own values and `APP_ENV=production`.

## Needed now

The first three are required: the app will not start without them. The rest are needed for staff sign-in, and for any rate-limited action, to work on a deployed address.

| Variable                               | What it is                                                                                                                                                                                                                   | Where the value comes from                                     |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| `NEXT_PUBLIC_SITE_URL`                 | The address browsers use for this deployment, with no path. Sign-in builds its return address from it, and so does every canonical link, share address and sitemap entry (ADR-047): in production it must be the real domain | The deployment's stable address, for example the Vercel domain |
| `NEXT_PUBLIC_SUPABASE_URL`             | `https://<project ref>.supabase.co`, **no path** (not `/rest/v1/`)                                                                                                                                                           | Supabase, Project Settings, API, Project URL                   |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | The publishable key (browser-safe)                                                                                                                                                                                           | Supabase, Project Settings, API                                |
| `SUPABASE_SERVICE_ROLE_KEY`            | Server-only secret. Used by the rate-limit counter and the audit log                                                                                                                                                         | Supabase, Project Settings, API. Never a `NEXT_PUBLIC_` name   |
| `RATE_LIMIT_HMAC_SECRET`               | At least 32 random characters. Without it every rate-limited anonymous action, such as the staff sign-in button, refuses with an internal error (it fails closed)                                                            | You generate it (below)                                        |
| `GOOGLE_LEADS_WEBHOOK_KEY`             | Optional. The key typed into each Google Ads lead form's webhook (ADR-229). Unset, the Google lead webhook answers 503                                                                                                       | You generate it (`ad-leads.md`)                                |
| `META_APP_SECRET`                      | Optional. The Meta app's secret: checks each lead notice's signature (ADR-229). Unset, the Meta lead webhook answers 503                                                                                                     | Meta app dashboard → App settings → Basic                      |
| `META_LEADS_VERIFY_TOKEN`              | Optional. Any 16+ characters; typed into the Meta app's webhook settings for Meta's one-time check                                                                                                                           | You generate it (`ad-leads.md`)                                |
| `META_LEADS_ACCESS_TOKEN`              | Optional. The Business Manager system user's token that reads leads (`leads_retrieval`). Unset, the Meta lead webhook answers 503                                                                                            | Business Manager → System users (`ad-leads.md`)                |
| `APP_ENV`                              | `dev` for the deployment that builds `develop`; `staging` or `production` later                                                                                                                                              | You choose                                                     |

Why `APP_ENV` matters: its default is `local`, which trusts no proxy headers, so on a deployed address every visitor would share one rate-limit bucket. Outside `production` the site sends `noindex`. In `local` and `dev` the SMS sender is a fake; in `staging` and `production` it is real or refuses. In `production` the Design Lab is never served.

Generate the secret in your own terminal and paste it straight into Vercel, never into a chat:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Changing `RATE_LIMIT_HMAC_SECRET` later only resets the visitor hashes, which is acceptable.

## Soon: customer phone sign-in (S3-T09)

| Variable                              | What it is                               | Where the value comes from                                                                                                                      |
| ------------------------------------- | ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `SEND_SMS_HOOK_SECRET`                | The signing secret for the Send SMS hook | Supabase shows it once when you add the hook (Authentication, Hooks). Needs the stable app address: `https://<address>/api/auth/hooks/send-sms` |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY`      | The CAPTCHA site key (browser-safe)      | Cloudflare Turnstile. Its secret key goes in the Supabase dashboard's CAPTCHA setting, not in Vercel                                            |
| `PING4SMS_API_KEY`                    | Real SMS sending: the account key        | The Ping4SMS panel. Never pasted into chat; replace it if it ever appears in one. Needed only where `APP_ENV` is `staging` or `production`      |
| `PING4SMS_SENDER_ID`                  | The six letter DLT sender                | Ping4SMS (their DLT entity for now; Find Prop's own once approved)                                                                              |
| `PING4SMS_TEMPLATE_ID`                | The DLT template id                      | Ping4SMS                                                                                                                                        |
| `PING4SMS_MESSAGE`                    | The DLT template text with `{#var#}`     | Exactly as registered, one `{#var#}` where the code goes. See `docs/runbooks/send-sms-hook.md`                                                  |
| `PING4SMS_ROUTE`                      | The Ping4SMS route; `2` when empty       | Ask Ping4SMS to confirm the route for OTP traffic                                                                                               |
| `SMS_PROVIDER`                        | `ping4sms` (when empty) or `msg91`       | Leave empty. `msg91` is a fallback only; the owner has no MSG91 account                                                                         |
| `MSG91_AUTH_KEY`, `MSG91_TEMPLATE_ID` | MSG91 fallback only                      | Used only with `SMS_PROVIDER=msg91`                                                                                                             |
| `MSG91_SENDER_ID`                     | Reserved; the OTP call does not use it   | MSG91                                                                                                                                           |

While `APP_ENV` is `dev`, phone codes go through the fake sender and Supabase's test numbers, so the SMS provider does not block building or testing the screens.

**Code lifetime (owner setting, each Supabase project).** The code screen says "Codes work for 5 minutes", so set the phone code expiry to **300 seconds** in the project's phone provider settings (the default is 3600). Supabase answers a wrong code and an expired one with the same error, so the screen calls a refused code "expired" only when five minutes have passed since it asked for one; with a longer expiry a code that is still valid could be called expired.

**CAPTCHA on dev.** Turnstile is free and needs only a Cloudflare account (no domain on Cloudflare). For the dev project and `localhost`, Cloudflare publishes dummy keys that work on any hostname (see "Testing" in Cloudflare's Turnstile documentation): a dummy site key in `.env.local` and the matching dummy **secret** in the Supabase dashboard's CAPTCHA setting (provider Turnstile). A dummy token is accepted only by a dummy secret, so dummy keys must never reach staging or production. Without `NEXT_PUBLIC_TURNSTILE_SITE_KEY` the sign-in page shows "Check failed" and Send code stays off (it fails closed). For staging and production, create one real widget per environment with that environment's hostnames.

## Email verification (owner settings, each Supabase project)

**Switched off for this version.** `FLAG_CUSTOMER_EMAIL` is off by default (`0`), and while it is off customers are never asked for an email: sign-in ends after the code (and the optional name), the dashboard shows no email card or reminder, and posting a property needs only the verified phone (the database checks an email only when the `site_settings` switch `posting_requires_verified_email` is on, which it is not by default; ADR-195, and `customer-email.md` for the order of switching both on). The server also refuses the add-email and resend-link actions with `NOT_FOUND`, so no customer email can be sent by calling them directly. Nothing was removed: when an email provider exists, do the steps below and set `FLAG_CUSTOMER_EMAIL=1` (in Vercel for the environment, and in `.env.local` locally) and the email step, the dashboard prompt and the post-property gate come back. Builders and admins are not affected: they sign in with Google, and a builder's address is added in Supabase by hand.

The combined checklist (mail setup, the two switches and their order, the test, the shared daily allowance with the enquiry mail) is in `customer-email.md`; the lessons below are what it was built from. Customers verify an email with a single-use link that Supabase sends and `/auth/confirm` finishes (S3-T09, ADD-03). None of this is an environment variable; all of it is set in the Supabase dashboard (Authentication, then Emails), and the email step cannot be tried live until it is done. The first live test (3 Nov 2026) taught the order below.

1. **Custom SMTP comes first, because it unlocks the templates.** With Supabase's built-in sender the Templates tab says "Set up custom SMTP to edit templates" and the email keeps the default link, which does not go to `/auth/confirm`. The built-in sender also reaches only the organisation's own team members, at 2 emails an hour. Set up custom SMTP (Resend, per the accounts checklist): on the SMTP Settings tab, host `smtp.resend.com`, port `465`, username `resend`, password an API key with sending access (never pasted into chat or a file, and rotated at once if it ever appears in a screenshot).
2. **A sender that can reach customers needs a verified domain.** Resend's shared test sender (`onboarding@resend.dev`) delivers only to the email the Resend account was created with. Here that is `developer@findsprop.com`, the reserved administrator's address, which the app refuses as a customer email on purpose (see below), so the test sender cannot be used to try the customer flow. Verify `findsprop.com` in Resend (Domains: add it, add the DNS records it shows, usually on a `send` subdomain; check it does not ask to replace an existing SPF record), then set Supabase's sender email to an address on it, for example `no-reply@findsprop.com`.
3. **The "Change email address" template.** A customer adds an email to a phone account, which Supabase treats as an email change. Make its link `{{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=email_change`. `{{ .RedirectTo }}` is the address the app sends with each request (`NEXT_PUBLIC_SITE_URL` plus `/auth/confirm`), so the same project serves localhost and the deployed site with no Site URL juggling. With the default link the visitor lands on the expired page.
4. **Redirect list.** Add `<site address>/auth/confirm` and `<site address>/auth/callback` under Authentication, then URL Configuration, for each address the app runs on (for local work `http://localhost:3000`, which means port 3000 must be free). If an address is missing, Supabase ignores `{{ .RedirectTo }}` and falls back to the Site URL, and the link lands on the expired page.
5. **Link lifetime.** The screen says "The link works for 1 hour"; Supabase's email link expiry is 3600 seconds by default, which matches. If you change it, change the screen text too (it is still marked "Duration to confirm").

**Do not try the flow with a reserved administrator address** (`developer@findsprop.com`, `support@drizzlemarketings.com`). That address already belongs to the administrator's Google account, so a customer cannot take it: the email step answers "We couldn't use that email" and does not say why, which is the protection working (ADR-010). Test with another address, for example a personal one, once the domain is verified.

The app limits emails itself: 5 per user per hour and 20 per address per day (the `email_link` scope), on top of Supabase's own limit (30 an hour once custom SMTP is on).

## Later and optional

| Variable                                              | When                                                                           |
| ----------------------------------------------------- | ------------------------------------------------------------------------------ |
| `OLA_MAPS_API_KEY`, `PLACES_DISABLED`                 | Place search (ADR-131); see "Place search" below                               |
| `RESEND_API_KEY`, `MAIL_FROM`, `MAIL_REPLY_TO`        | Enquiry mail (ADR-181); see "Enquiry mail" below                               |
| `MAIL_DEV_ALLOWLIST`                                  | Dev and staging only: the addresses they may mail (ADR-181)                    |
| `NEXT_PUBLIC_MAP_STYLE_URL`                           | When the map view is built                                                     |
| `AI_PROVIDER`, `AI_MODEL`, `OPENAI_API_KEY`           | When the AI chat is switched on (see below)                                    |
| `AI_REASONING_EFFORT`                                 | Optional; blank keeps the model default (see below)                            |
| Error tracking variables                              | When error tracking is switched on (see below)                                 |
| `FLAG_AI_SEARCH`, `FLAG_MAP_VIEW`, `FLAG_PG_LISTINGS` | Leave unset (off). They hide those features and their navigation               |
| `FLAG_AI_PLACE_SEARCH`                                | Leave unset (off) until AI place search is switched on (see below)             |
| `FLAG_CUSTOMER_EMAIL`                                 | Leave `0` until an email provider is set up (see "Email verification")         |
| `FLAG_AI_WEB_SEARCH`                                  | Leave `0` until the trusted-site list is in (see "AI chat" below)              |
| `FLAG_BUYER_INTEREST`                                 | Leave `0` until the owner and a lawyer approve the privacy paragraph (ADR-226) |
| `FLAG_AI_BUYER_MEMORY`                                | Leave `0` until the owner and a lawyer approve the privacy paragraph (ADR-249) |
| `FLAG_EXPLORE_3D`                                     | Leave `0` until the owner turns Explore in 3D on, dev first (ADR-235)          |
| `DESIGN_LAB`                                          | `1` only for review on local or dev; ignored in production                     |

## Place search (ADR-131)

Place search turns a typed place such as "KK Nagar" into a position. It uses Ola Maps Places Autocomplete, called from the server only; the key is never sent to a browser.

- `OLA_MAPS_API_KEY`: the **API key** of an Ola Maps credential (Krutrim Cloud, Ola Maps, Maps Credentials; open the credential and copy the API key, not the client secret). Use **one key for dev and a separate one for production**, set in Vercel for each environment. Without it, local and dev show a fixed list of Chennai places so a developer sees suggestions; staging and production show no suggestions and the search box falls back to typed text. The page keeps working either way.
- `PLACES_DISABLED`: `1` turns every lookup off at once (the kill switch); leave it `0` (or unset) normally. Use it if a bot is burning the quota; set it in Vercel and redeploy.
- Ola gives the first 100,000 calls per API per month free and then charges per call from prepaid credits (checked 16 Nov 2026; the balance is read in Ola's own console). If the balance runs out the lookups answer "refused" and the search box falls back to typed text.
- `FLAG_AI_PLACE_SEARCH`: `1` lets the AI chat find homes near a place ("homes near KK Nagar", ADR-142). It does nothing unless `FLAG_AI_SEARCH` is `1` too, and it needs `OLA_MAPS_API_KEY`: without a key, or with `PLACES_DISABLED=1`, the chat says it cannot look that place up and offers the localities list. Off by default: with it off the chat's search tool and prompt are exactly as before. The place text is looked up on the server and the model never receives anything from Ola. Each lookup is counted on the admin dashboard under the caller "AI chat", and it shares the search box's `places` rate limit (60 a minute per visitor). To try it: set it to `1` in Vercel for dev, redeploy, and ask the chat for "homes near Velachery". To switch it off again set `0` and redeploy.
- A wrong key answers `401 Unauthorized`. Check that the key is the API key, that the credential is active, and that no website or address restriction blocks the server.

## Enquiry mail (Resend; ADR-181)

The full runbook (setup order, reading the logs, limits, switching mail off, the first live send) is `enquiry-mail.md`; this section lists only the settings.

When someone sends an enquiry the site will mail the poster and, if the enquirer typed an email, the enquirer. This is separate from the sign-in email above: it does not use Supabase's mail settings, only the app's own key.

- `RESEND_API_KEY`: a Resend API key with **sending access** for the `findsprop.com` domain only. Create a new key (never reuse one that was pasted in chat) and set it in Vercel for Preview and Production and in `.env.local`. **Without it no mail is sent, in any environment**, and nothing breaks.
- `MAIL_FROM` (default `no-reply@findsprop.com`) and `MAIL_REPLY_TO` (default `support@findsprop.com`): leave unset to use the defaults. The sending domain must be **Verified** in Resend (Domains: add `findsprop.com`, add the DNS records it shows, usually on a `send` subdomain, so the existing Google mail records stay). The mailbox `support@findsprop.com` must exist so replies are read.
- `MAIL_DEV_ALLOWLIST`: comma separated addresses, or `@domain` for a whole domain, for example `tester@example.com,@findsprop.com`. Dev and staging mail **only** these; an empty list mails nobody. Production ignores it. A developer's machine (`APP_ENV=local`) never mails, whatever the key.
- Resend's free plan is about 3,000 mails a month and 100 a day, three verified domains, with a short log (30 days). When the day's allowance is used Resend refuses (`daily_quota_exceeded` in the log) and the mail is lost; the enquiry itself is never affected. Dev and production share it.
- Since ADR-188 the enquiry actions send: after an enquiry about a home or a lead about a project is stored, the poster is mailed (a home's private contact email, or the builder's email) and the enquirer gets a confirmation if they typed an email. The mail runs after the answer, a failure is only logged (never an address or text), and each poster gets at most 20 such notifications a day (past that, the mails are skipped and the log says so). No new setting.

## Error tracking (optional; ADR-130)

Everything is off until the addresses are set, and every variable is optional. The Sentry project belongs to the owner's own account (EU region, free plan). One project serves every environment; the environment label tells them apart.

| Variable                         | What it is                                                               | Where the value comes from                                                                                  |
| -------------------------------- | ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| `SENTRY_DSN`                     | The project address the server sends reports to                          | Sentry, Project Settings, Client Keys (DSN). Not secret, but keep it out of chat anyway                     |
| `NEXT_PUBLIC_SENTRY_BROWSER_DSN` | The same address, for the browser (it is visible in the page by design)  | The same value as `SENTRY_DSN`                                                                              |
| `NEXT_PUBLIC_SENTRY_ENVIRONMENT` | The environment label on browser reports: `dev`, `staging`, `production` | You choose; use the same word as `APP_ENV` so server and browser reports filter together                    |
| `SENTRY_AUTH_TOKEN`              | Uploads source maps at build time (part 3)                               | Sentry, Settings, Auth Tokens. A secret: only in Vercel's build settings, never in chat, a file or the page |
| `VERCEL_GIT_COMMIT_SHA`          | The release name on server reports                                       | Set by Vercel on every deployment; do not set it yourself                                                   |

The browser addresses are read when the site is built, so a change needs a new deployment. The content security policy allows the browser to send reports to the host named in `NEXT_PUBLIC_SENTRY_BROWSER_DSN` (and only that host, and only if it ends in `.sentry.io`), so setting it needs no other change.

## Google Analytics (optional; ADR-230)

| Variable                        | What it is                                                                  | Where the value comes from                                                              |
| ------------------------------- | --------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_GA_MEASUREMENT_ID` | The GA4 measurement id (`G-` and letters or digits; a `GTM-` id is refused) | Google Analytics, Admin, Data streams, the site's stream. Not secret: it is in the page |

Set it on Vercel **Production only** (done 2 Dec 2026: `G-7RV7PQ211H`). Where it is unset (dev, preview, local, CI) there is no cookie banner, no Google script and no Google host in the content security policy. Where it is set, the public pages ask once, and the tag loads only after the visitor presses Accept. It is read when the site is built, so a change needs a new deployment. Turn on "Page changes based on browser history events" in the stream's enhanced measurement, or client-side page changes are not counted.

## Meta Pixel (optional; ADR-243)

| Variable                    | What it is                                                | Where the value comes from                                                             |
| --------------------------- | --------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_META_PIXEL_ID` | The Meta Pixel id (digits only; anything else is refused) | Meta Events Manager, Data sources, the Pixel's settings. Not secret: it is in the page |

Set it on Vercel **Production only** (`29733642186261131`). Where it is unset (dev, preview, local, CI) there is no Meta script and no Meta host in the content security policy. Where it is set, the same cookie question as Google Analytics asks once (one Accept covers both), and the Pixel loads only after Accept. Advanced matching is off in code (`autoConfig` off, no user data); leave "Automatic advanced matching" off in Events Manager too. It is read when the site is built, so a change needs a new deployment.

## Meta Conversions API (optional; ADR-245)

| Variable                    | What it is                                                                                                                            | Where the value comes from                                                                     |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `META_CAPI_ACCESS_TOKEN`    | Server-only secret. Lets our server send the `Lead` and `Schedule` events to Meta as well as the browser. Never a `NEXT_PUBLIC_` name | Meta Events Manager, the Pixel, Settings, Conversions API, Generate access token               |
| `META_CAPI_TEST_EVENT_CODE` | Optional, only while testing. Server events then show in Events Manager, Test events. Remove it when the test is done                 | Meta Events Manager, the Pixel, Test events, "Test server events" (a code such as `TEST12345`) |

Set the token on Vercel **Production only**, as a sensitive variable, next to `NEXT_PUBLIC_META_PIXEL_ID` (the server uses the same Pixel id). Without the token or the Pixel id the server sends nothing, so dev, preview, local work and CI are unchanged. It is read at run time, so a change needs a new deployment (Redeploy) to reach running functions.

The server sends an event only when the visitor pressed Accept: each enquiry and visit form sends the cookie answer with the request, and only `true` counts. It sends the same event id as the browser, so Meta counts each enquiry or visit once. It sends no name, phone, email or message (advanced matching is off).

To check it: put the code from Test events in `META_CAPI_TEST_EVENT_CODE` on Production, redeploy, accept the cookie question on the live site, send an enquiry or book a visit, and watch Test events: the same event shows from the browser and from the server, marked as deduplicated. Then delete `META_CAPI_TEST_EVENT_CODE` and redeploy. A failed send is in the Vercel logs as "meta capi send failed" (and in Sentry when it is on).

## AI chat (optional while `FLAG_AI_SEARCH` is off)

The first three are server-only (read in `src/server/env.ts`, never `NEXT_PUBLIC_`) and optional. `chooseAiProvider("openai")` in `src/server/ai/` reads `OPENAI_API_KEY` and `AI_MODEL`, and refuses (naming the variable, never a value) if either is missing. Leave them unset until the chat is switched on.

| Variable               | What it is                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Where the value comes from                                                                                                                                                              |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `AI_PROVIDER`          | `fake`, `openai` or `gemini`. `fake` is the scripted provider for tests and local work                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | You choose. `openai` is the first real provider (ADR-128)                                                                                                                               |
| `AI_MODEL`             | The model id the provider is called with. No model name is written in code                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | You choose, after the provider spike (`docs/runbooks/ai-spike.md`)                                                                                                                      |
| `OPENAI_API_KEY`       | The OpenAI API key, used only with `AI_PROVIDER=openai`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | The OpenAI dashboard, a project key. Never pasted into chat or committed; replace it if it ever appears in one                                                                          |
| `AI_REASONING_EFFORT`  | **Optional.** `none`, `minimal`, `low`, `medium`, `high`, `xhigh` or `max`; sent as `reasoning.effort` to OpenAI only. Blank or unset sends no reasoning field at all (the model's own default). Any other value fails the environment check                                                                                                                                                                                                                                                                                                                                                                                                                             | You choose. To compare speed: set it in Vercel dev, redeploy, compare `duration_ms` before and after (`ai-chat.md` section 4). Usage rows do not record it: note the time of the change |
| `FLAG_AI_WEB_SEARCH`   | `1` lets the chat search the trusted websites of `src/config/web-search.ts` when findsprop has no answer (ADR-218), for signed-in customers, with `AI_PROVIDER=openai` only. Each search costs about 1 US cent. `0` or unset: off. Read when the server starts, so a change takes a redeploy                                                                                                                                                                                                                                                                                                                                                                             |
| `FLAG_BUYER_INTEREST`  | `1` records buyer interest points for signed-in customers (chat tools and website), shows the "Let builders and agents contact me" setting and the call-back notice, and opens the admin page Buyer interest (ADR-226). `0` or unset: nothing is recorded, shown or sent. Keep `0` until `docs/legal/buyer-interest-policy-draft.md` is approved and published. Read when the server starts, so a change takes a redeploy                                                                                                                                                                                                                                                |
| `FLAG_AI_BUYER_MEMORY` | `1` lets the AI chat remember a signed-in buyer who agrees (ADR-249): after their first search it asks, with the fixed words and buttons, whether to remember what they look for; with a yes it keeps the needs and the liked and skipped homes in `customer_search_needs`, greets them back on the next visit and ranks with it; "forget it" in the chat deletes it. `0` or unset: nothing is asked, kept or read, and the prompt and tools are as before. Keep `0` until the privacy paragraph in `AI_FIRST_TIME_BUYER_HANDOVER.md` (step 5a) is approved and published, and the migration is on production. Read when the server starts, so a change takes a redeploy |
| `FLAG_EXPLORE_3D`      | `1` opens Explore in 3D (ADR-235): the `/explore` page (city, builder, project and floors in one 3D scene) and, from the next step, its "See in 3D" links. `0` or unset: `/explore` is "not found", no link points to it, and every page is exactly as before. Read when the server starts, so a change takes a redeploy                                                                                                                                                                                                                                                                                                                                                 |

## Not variables, but needed on the deployed address

Settings in the Supabase dashboard of each project:

- **Redirect URLs:** add `https://<address>/auth/callback` (staff Google sign-in).
- **Before User Created guard:** switch it on in each project (`docs/runbooks/before-user-created-hook.md`).
- **Send SMS hook and CAPTCHA:** when phone sign-in is built.

## Checking a deployment

After setting values, redeploy (Vercel applies changed variables only to new deployments) and open `/api/health`. If the build or the boot fails with "Invalid server environment variables" or "Invalid public environment variables", the message lists the names to fix, never the values.
